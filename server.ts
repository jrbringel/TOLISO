import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_CATEGORIES = [
  'Alimentação',
  'Casa',
  'Transporte',
  'Saúde',
  'Lazer',
  'Outros',
] as const;

type AllowedCategory = (typeof ALLOWED_CATEGORIES)[number];

interface ParsedExpenseItem {
  description: string;
  category: AllowedCategory;
  amount: number;
  date?: string;
}

interface ParseRequestBody {
  message?: unknown;
  imageBase64?: unknown;
  imageMimeType?: unknown;
  monthLabel?: unknown;
  defaultDate?: unknown;
  existingSummary?: unknown;
}

let cachedApiKey = '';
let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    cachedApiKey = '';
    cachedClient = null;
    return null;
  }
  if (cachedClient && cachedApiKey === apiKey) {
    return cachedClient;
  }
  cachedApiKey = apiKey;
  cachedClient = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  return cachedClient;
}

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function sanitizeCategory(value: unknown): AllowedCategory {
  if (typeof value === 'string') {
    const normalized = normalizeText(value);
    for (const cat of ALLOWED_CATEGORIES) {
      if (normalizeText(cat) === normalized) return cat;
    }
    if (
      normalized.includes('aliment') ||
      normalized.includes('mercad') ||
      normalized.includes('restaur') ||
      normalized.includes('comida') ||
      normalized.includes('padar') ||
      normalized.includes('lanch') ||
      normalized.includes('cafe')
    ) {
      return 'Alimentação';
    }
    if (
      normalized.includes('casa') ||
      normalized.includes('moradia') ||
      normalized.includes('luz') ||
      normalized.includes('energ') ||
      normalized.includes('alug') ||
      normalized.includes('agua') ||
      normalized.includes('internet') ||
      normalized.includes('condomin')
    ) {
      return 'Casa';
    }
    if (
      normalized.includes('transp') ||
      normalized.includes('uber') ||
      normalized.includes('99') ||
      normalized.includes('gasol') ||
      normalized.includes('combust') ||
      normalized.includes('onib') ||
      normalized.includes('metro') ||
      normalized.includes('estacion')
    ) {
      return 'Transporte';
    }
    if (
      normalized.includes('saud') ||
      normalized.includes('farm') ||
      normalized.includes('medic') ||
      normalized.includes('drog') ||
      normalized.includes('consult') ||
      normalized.includes('exame')
    ) {
      return 'Saúde';
    }
    if (
      normalized.includes('lazer') ||
      normalized.includes('cinema') ||
      normalized.includes('viag') ||
      normalized.includes('show') ||
      normalized.includes('stream')
    ) {
      return 'Lazer';
    }
  }
  return 'Outros';
}

function isValidBrDate(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9]{2}\/[0-9]{2}\/[0-9]{4}$/.test(value.trim());
}

function deduplicateItems(
  items: ParsedExpenseItem[],
  hasReceiptImage: boolean,
  userRequestedItemization: boolean,
): ParsedExpenseItem[] {
  const seenExact = new Set<string>();
  const unique: ParsedExpenseItem[] = [];

  for (const item of items) {
    const key = `${normalizeText(item.description)}|${item.amount.toFixed(2)}|${item.date ?? ''}`;
    if (seenExact.has(key)) continue;
    seenExact.add(key);
    unique.push(item);
  }

  // When a receipt image is attached without an explicit request to itemize,
  // guard against common duplicate returns where total + payment method share the exact same amount.
  if (hasReceiptImage && !userRequestedItemization && unique.length > 1) {
    const firstAmount = unique[0].amount.toFixed(2);
    const allSameAmount = unique.every((it) => it.amount.toFixed(2) === firstAmount);
    if (allSameAmount) {
      return [unique[0]];
    }
    // Check if one entry is the exact sum of the remaining entries (subtotal + total mirror)
    const totalSum = unique.reduce((acc, it) => acc + it.amount, 0);
    const maxItem = unique.reduce((best, it) => (it.amount > best.amount ? it : best), unique[0]);
    if (Math.abs(totalSum - maxItem.amount * 2) < 0.05) {
      return [maxItem];
    }
  }

  return unique;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.post('/api/assistant/parse', async (req, res) => {
    try {
      const body = (req.body ?? {}) as ParseRequestBody;
      const message = typeof body.message === 'string' ? body.message.trim().slice(0, 2000) : '';
      const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      const imageMimeType =
        typeof body.imageMimeType === 'string' && ALLOWED_IMAGE_MIME.has(body.imageMimeType.trim())
          ? body.imageMimeType.trim()
          : '';
      const monthLabel =
        typeof body.monthLabel === 'string' ? body.monthLabel.trim().slice(0, 40) : 'Dezembro 2026';
      const defaultDate = isValidBrDate(body.defaultDate) ? body.defaultDate.trim() : '31/12/2026';
      const existingSummary =
        typeof body.existingSummary === 'string' ? body.existingSummary.trim().slice(0, 600) : '';

      if (!message && !imageBase64) {
        res.status(400).json({ error: 'Envie uma mensagem ou anexe uma foto de comprovante.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(500).json({
          error: 'Chave da API Gemini não configurada no servidor. Verifique Settings > Secrets.',
        });
        return;
      }

      const hasImage = Boolean(imageBase64 && imageMimeType);
      const normalizedMsg = normalizeText(message);
      const userRequestedItemization =
        normalizedMsg.includes('detalh') ||
        normalizedMsg.includes('separ') ||
        normalizedMsg.includes('cada item') ||
        normalizedMsg.includes('itens da nota') ||
        normalizedMsg.includes('por item');

      const systemInstruction = [
        `Você é o assistente financeiro do Toliso.`,
        `Extraia despesas em português (Brasil) para a planilha de ${monthLabel}.`,
        `Regras obrigatórias:`,
        `1. Categorias permitidas exatamente: "Alimentação", "Casa", "Transporte", "Saúde", "Lazer", "Outros".`,
        `2. COMPROVANTE / NOTA FISCAL / PIX: se houver uma imagem de comprovante, retorne EXATAMENTE 1 lançamento consolidado com o nome do estabelecimento/recebedor e o VALOR FINAL PAGO — a menos que o usuário peça explicitamente para detalhar cada item. NUNCA duplique subtotal, valor pago, imposto, desconto, troco ou linha de cartão/PIX como segundo lançamento.`,
        `3. Se o texto do usuário citar vários gastos distintos, separe cada um (máx. 10 itens).`,
        `4. Valores devem ser números decimais positivos em reais (ex.: "R$ 248,90" -> 248.9).`,
        `5. Descrições curtas e naturais em português (máx. 80 caracteres).`,
        `6. Data no formato DD/MM/AAAA usando ${defaultDate} como referência quando não estiver explícita.`,
        `7. Se for apenas uma pergunta sobre o orçamento sem gasto novo, retorne items: [] e responda de forma direta.`,
        `8. No campo "reply", escreva uma frase curta confirmando o registro ou respondendo à dúvida.`,
        existingSummary ? `Resumo atual do mês: ${existingSummary}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const input = hasImage
        ? [
            {
              type: 'image' as const,
              mime_type: imageMimeType,
              data: imageBase64,
            },
            {
              type: 'text' as const,
              text:
                message ||
                'Leia este comprovante e registre exatamente 1 lançamento consolidado com o estabelecimento/recebedor e o valor final pago.',
            },
          ]
        : message;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input,
        system_instruction: systemInstruction,
        store: false,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: {
                type: 'string',
                description:
                  'Resposta curta em português confirmando os lançamentos ou respondendo à dúvida.',
              },
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    description: { type: 'string' },
                    category: {
                      type: 'string',
                      enum: ['Alimentação', 'Casa', 'Transporte', 'Saúde', 'Lazer', 'Outros'],
                    },
                    amount: { type: 'number' },
                    date: { type: 'string' },
                  },
                  required: ['description', 'category', 'amount'],
                },
              },
            },
            required: ['reply', 'items'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'O assistente não retornou conteúdo. Tente novamente.' });
        return;
      }

      const parsed = JSON.parse(rawText) as { reply?: unknown; items?: unknown };
      const reply =
        typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.trim().slice(0, 1800)
          : 'Pronto, analisei sua mensagem.';

      const rawItems = Array.isArray(parsed.items) ? parsed.items.slice(0, 10) : [];
      const sanitizedItems: ParsedExpenseItem[] = [];
      for (const entry of rawItems) {
        if (!entry || typeof entry !== 'object') continue;
        const candidate = entry as Record<string, unknown>;
        const description =
          typeof candidate.description === 'string' ? candidate.description.trim().slice(0, 160) : '';
        const amount =
          typeof candidate.amount === 'number' && Number.isFinite(candidate.amount)
            ? Math.round(candidate.amount * 100) / 100
            : NaN;
        if (!description || !Number.isFinite(amount) || amount <= 0 || amount > 1000000) continue;
        const item: ParsedExpenseItem = {
          description,
          category: sanitizeCategory(candidate.category),
          amount,
        };
        if (isValidBrDate(candidate.date)) {
          item.date = candidate.date.trim();
        }
        sanitizedItems.push(item);
      }

      const items = deduplicateItems(sanitizedItems, hasImage, userRequestedItemization);
      res.json({ reply, items });
    } catch (error) {
      const errObj = error && typeof error === 'object' ? (error as Record<string, unknown>) : null;
      const status = typeof errObj?.status === 'number' ? errObj.status : 0;
      const msg = error instanceof Error ? error.message : String(error);

      if (
        status === 401 ||
        status === 403 ||
        msg.includes('401') ||
        msg.includes('403') ||
        msg.includes('UNAUTHENTICATED') ||
        msg.includes('ACCESS_TOKEN_TYPE_UNSUPPORTED') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('API_KEY_INVALID')
      ) {
        console.warn(
          `Gemini API authentication failed (${status || 401}). Update GEMINI_API_KEY in Settings > Secrets.`,
        );
        res.status(status === 403 ? 403 : 401).json({
          error:
            'Chave da API Gemini inválida ou não autorizada. Abra Settings > Secrets, configure uma chave válida do Gemini e tente novamente.',
        });
        return;
      }
      if (
        status === 402 ||
        msg.includes('402') ||
        msg.toLowerCase().includes('prepayment credits are depleted')
      ) {
        console.warn('Gemini API billing error (402): prepayment credits depleted.');
        res.status(402).json({
          error:
            'Os créditos pré-pagos da chave da API Gemini acabaram. Adicione créditos em aistudio.google.com/billing ou troque a chave em Settings > Secrets.',
        });
        return;
      }
      if (status === 429 || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        console.warn('Gemini API quota exceeded (429).');
        res.status(429).json({
          error:
            'Limite de uso da API Gemini atingido temporariamente. Tente novamente em instantes.',
        });
        return;
      }
      console.error('Assistant parse error:', status || 'unknown', msg);
      res.status(502).json({
        error: 'Não foi possível processar a mensagem com o assistente agora. Tente novamente.',
      });
    }
  });

  const isProduction =
    process.env.NODE_ENV === 'production' ||
    fs.existsSync(path.join(__dirname, 'dist', 'index.html'));
  const port = Number(process.env.PORT) || 3000;

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Toliso server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
