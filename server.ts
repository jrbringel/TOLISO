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
  existingSummary?: unknown;
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

function sanitizeCategory(value: unknown): AllowedCategory {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    for (const cat of ALLOWED_CATEGORIES) {
      if (cat.toLowerCase() === normalized) return cat;
    }
    if (normalized.includes('aliment') || normalized.includes('mercad') || normalized.includes('restaur') || normalized.includes('comida') || normalized.includes('padar')) {
      return 'Alimentação';
    }
    if (normalized.includes('casa') || normalized.includes('moradia') || normalized.includes('luz') || normalized.includes('energ') || normalized.includes('alug') || normalized.includes('água') || normalized.includes('agua')) {
      return 'Casa';
    }
    if (normalized.includes('transp') || normalized.includes('uber') || normalized.includes('gasol') || normalized.includes('combust') || normalized.includes('ôni') || normalized.includes('metro')) {
      return 'Transporte';
    }
    if (normalized.includes('saúd') || normalized.includes('saud') || normalized.includes('farm') || normalized.includes('medic') || normalized.includes('drog')) {
      return 'Saúde';
    }
    if (normalized.includes('lazer') || normalized.includes('cinema') || normalized.includes('viag') || normalized.includes('show')) {
      return 'Lazer';
    }
  }
  return 'Outros';
}

function isValidBrDate(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9]{2}\/[0-9]{2}\/[0-9]{4}$/.test(value.trim());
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
      const existingSummary =
        typeof body.existingSummary === 'string' ? body.existingSummary.trim().slice(0, 600) : '';

      if (!message && !imageBase64) {
        res.status(400).json({ error: 'Envie uma mensagem ou anexe uma foto de comprovante.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'Chave da API Gemini não configurada no servidor. Verifique Settings > Secrets.',
        });
        return;
      }

      const systemInstruction = [
        `Você é Plana, o assistente financeiro pessoal do aplicativo Toliso.`,
        `Sua função é extrair lançamentos de despesas em português (Brasil) a partir de mensagens naturais ou fotos de notas fiscais/comprovantes, para preencher a planilha de ${monthLabel}.`,
        `Regras:`,
        `1. Categorias permitidas exatamente como escrito: "Alimentação", "Casa", "Transporte", "Saúde", "Lazer", "Outros".`,
        `2. Extraia até 10 itens por mensagem. Se o texto mencionar vários gastos, separe cada um.`,
        `3. Converta valores para número decimal positivo em reais (ex.: "R$ 248,90" -> 248.9).`,
        `4. Escreva descrições curtas, claras e naturais em português (máximo 80 caracteres).`,
        `5. Se houver uma data explícita (ex.: "ontem", "dia 15"), use o formato DD/MM/AAAA considerando hoje como 31/12/2026. Se não houver data, omita "date".`,
        `6. Se o usuário fizer apenas uma pergunta sobre o orçamento e não informar nenhum gasto novo, retorne items vazio ([]) e responda de forma direta e prestativa usando o resumo atual fornecido.`,
        `7. No campo "reply", escreva uma frase curta e acolhedora confirmando o registro (ex.: "Anotei os 3 gastos na sua planilha de dezembro e já organizei por categoria:") ou respondendo à dúvida.`,
        existingSummary ? `Resumo atual do mês: ${existingSummary}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const input =
        imageBase64 && imageMimeType
          ? [
              {
                type: 'image' as const,
                mime_type: imageMimeType,
                data: imageBase64,
              },
              {
                type: 'text' as const,
                text: message || 'Extraia todos os gastos visíveis neste comprovante ou nota fiscal.',
              },
            ]
          : message;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: {
                type: 'string',
                description: 'Resposta curta e amigável em português confirmando os itens ou respondendo à dúvida.',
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
      const items: ParsedExpenseItem[] = [];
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
        items.push(item);
      }

      res.json({ reply, items });
    } catch (error) {
      console.error('Assistant parse error:', error);
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
        res.status(403).json({
          error: 'Chave da API Gemini inválida ou sem permissão. Verifique Settings > Secrets.',
        });
        return;
      }
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'Limite de uso da API Gemini atingido temporariamente. Tente novamente em instantes.',
        });
        return;
      }
      res.status(502).json({
        error: 'Não foi possível processar a mensagem com o assistente agora. Tente novamente.',
      });
    }
  });

  const isProduction = process.env.NODE_ENV === 'production' || fs.existsSync(path.join(__dirname, 'dist', 'index.html'));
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
