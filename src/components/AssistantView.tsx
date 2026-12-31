import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type {
  AppRoute,
  ChatMessageRecord,
  ExpenseCategory,
  ExpenseRecord,
  ExtractedItemSummary,
} from '../types';
import {
  DEFAULT_MONTH_LABEL,
  DEFAULT_TODAY_BR,
  LIMITS,
  formatBRL,
} from '../types';
import { CategoryBadge } from './CategoryBadge';

interface AssistantViewProps {
  messages: ChatMessageRecord[];
  expenses: ExpenseRecord[];
  monthlyBudget: number;
  userName: string;
  onNavigate: (route: AppRoute) => void;
  onLogAssistantTurn: (
    userText: string,
    assistantReply: string,
    items: Array<{
      description: string;
      category: ExpenseCategory;
      amount: number;
      date?: string;
    }>,
  ) => Promise<void>;
  onSeedSampleData: () => Promise<void>;
  seeding: boolean;
}

const QUICK_PROMPTS = [
  { label: '+ Farmácia R$ 68,50', text: 'Farmácia Drogasil R$ 68,50' },
  { label: '+ Almoço em família R$ 145,00', text: 'Almoço em família R$ 145,00' },
  { label: '+ Gasolina R$ 180,00', text: 'Gasolina posto Ipiranga R$ 180,00' },
];

export function AssistantView({
  messages,
  expenses,
  monthlyBudget,
  userName,
  onNavigate,
  onLogAssistantTurn,
  onSeedSampleData,
  seeding,
}: AssistantViewProps) {
  const [inputText, setInputText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attachedFile, setAttachedFile] = useState<{
    name: string;
    mimeType: string;
    base64: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const todayExpenses = expenses.filter((e) => e.date === DEFAULT_TODAY_BR);
  const todayTotal = todayExpenses.reduce((sum, e) => sum + e.amount, 0);
  const monthTotal = expenses.reduce((sum, e) => sum + e.amount, 0);
  const budgetPctDiff =
    monthlyBudget > 0 ? Math.round(((monthlyBudget - monthTotal) / monthlyBudget) * 100) : 0;

  const firstName = userName.trim().split(/\s+/)[0] || 'Mariana';

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Anexe uma imagem (JPG, PNG ou WebP) da nota fiscal ou comprovante.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('A imagem deve ter no máximo 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : '';
      if (base64) {
        setAttachedFile({
          name: file.name,
          mimeType: file.type,
          base64,
        });
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleQuickPrompt = (promptText: string) => {
    setInputText(promptText);
    textInputRef.current?.focus();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim().slice(0, LIMITS.CONTENT_MAX);
    if (!trimmed && !attachedFile) return;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const existingSummary = `Total gasto no mês: ${formatBRL(monthTotal)} de um orçamento de ${formatBRL(monthlyBudget)} (${expenses.length} lançamentos).`;

      const response = await fetch('/api/assistant/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          imageBase64: attachedFile?.base64,
          imageMimeType: attachedFile?.mimeType,
          monthLabel: DEFAULT_MONTH_LABEL,
          existingSummary,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        reply?: string;
        items?: Array<{
          description: string;
          category: ExpenseCategory;
          amount: number;
          date?: string;
        }>;
      };

      if (!response.ok) {
        throw new Error(data.error || 'Erro ao conversar com o assistente.');
      }

      const userLabel =
        trimmed || (attachedFile ? `Comprovante anexado: ${attachedFile.name}` : 'Novo comprovante');
      const items = Array.isArray(data.items) ? data.items : [];
      const reply = data.reply || 'Pronto, analisei sua mensagem.';

      await onLogAssistantTurn(userLabel, reply, items);

      setInputText('');
      setAttachedFile(null);
      window.setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 60);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível enviar sua mensagem. Tente novamente.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto flex flex-col gap-gutter-lg animate-screen-enter">
      {/* Cabeçalho da página */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Comunicação com o assistente
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Informe seus gastos em linguagem natural para preencher a planilha de dezembro
            automaticamente.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('planilha')}
          className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm min-h-[40px] rounded bg-baby-blue-tint text-light-on-primary-container border border-baby-blue-soft font-body transition-colors duration-state-change hover:bg-baby-blue-soft self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            table_chart
          </span>
          <span className="font-label text-label-lg">Abrir planilha</span>
        </button>
      </header>

      {/* Grade principal: Chat + Resumo lateral */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Coluna do chat */}
        <section className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg flex flex-col overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <div className="w-8 h-8 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  edit_note
                </span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-title text-title-md text-light-on-surface truncate">
                  Assistente de Lançamentos
                </span>
                <span className="font-label text-label-sm text-light-tertiary truncate">
                  Conectado à Planilha de {DEFAULT_MONTH_LABEL}
                </span>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-baby-blue-tint text-light-on-primary-container font-label text-label-sm whitespace-nowrap shrink-0 tabular-nums">
              {expenses.length} {expenses.length === 1 ? 'lançamento' : 'lançamentos'}
            </span>
          </div>

          {/* Histórico de mensagens */}
          <div className="p-gutter-lg flex flex-col gap-gutter-lg min-h-[420px] max-h-[560px] overflow-y-auto">
            {messages.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-gutter-md py-gutter-xl">
                <div className="w-12 h-12 rounded-full bg-baby-blue-tint text-light-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                    chat_bubble
                  </span>
                </div>
                <div className="max-w-md flex flex-col gap-gutter-xs">
                  <h2 className="font-title text-title-md text-light-on-surface">
                    Pronto para anotar seus gastos
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Escreva uma frase como &ldquo;Gastei R$ 248,90 no mercado e R$ 42,00 de
                    Uber&rdquo; ou anexe a foto de um comprovante.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void onSeedSampleData()}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm min-h-[40px] rounded bg-baby-blue-tint text-light-on-primary-container border border-baby-blue-soft font-label text-label-lg hover:bg-baby-blue-soft transition-colors duration-state-change disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    playlist_add
                  </span>
                  <span>
                    {seeding ? 'Carregando exemplos...' : 'Carregar exemplos de dezembro'}
                  </span>
                </button>
              </div>
            ) : (
              messages.map((msg) =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="flex flex-col items-end gap-gutter-xs">
                    <div className="max-w-lg bg-baby-blue-tint border border-baby-blue-soft rounded-lg px-gutter-md py-gutter-sm">
                      <p className="font-body text-body-md text-light-on-primary-container text-pretty">
                        {msg.content}
                      </p>
                    </div>
                    <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                      {firstName} · {msg.timeLabel}
                    </span>
                  </div>
                ) : (
                  <div key={msg.id} className="flex flex-col items-start gap-gutter-xs">
                    <div className="max-w-xl w-full bg-light-surface-container-low border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-md">
                      <p className="font-body text-body-md text-light-on-surface text-pretty">
                        {msg.content}
                      </p>

                      {msg.extractedItems && msg.extractedItems.length > 0 && (
                        <>
                          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded divide-y divide-light-outline-variant">
                            {msg.extractedItems.map((item: ExtractedItemSummary, idx: number) => (
                              <div
                                key={`${msg.id}-item-${idx}`}
                                className="px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm"
                              >
                                <div className="flex items-center gap-gutter-sm min-w-0">
                                  <span className="font-body text-body-md text-light-on-surface truncate">
                                    {item.description}
                                  </span>
                                  <CategoryBadge category={item.category} />
                                </div>
                                <span className="font-mono text-mono-md text-light-on-surface tabular-nums shrink-0">
                                  {formatBRL(item.amount)}
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs">
                            <span className="font-label text-label-sm text-light-tertiary flex items-center gap-1 tabular-nums">
                              <span
                                className="material-symbols-outlined text-[16px]"
                                aria-hidden="true"
                              >
                                check_circle
                              </span>
                              Total adicionado: {formatBRL(msg.extractedTotal)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onNavigate('planilha')}
                              className="font-label text-label-lg text-light-primary hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              Conferir na planilha
                              <span
                                className="material-symbols-outlined text-[16px]"
                                aria-hidden="true"
                              >
                                arrow_forward
                              </span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                    <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                      Plana · {msg.timeLabel}
                    </span>
                  </div>
                ),
              )
            )}

            {submitting && (
              <div className="flex flex-col items-start gap-gutter-xs animate-screen-enter">
                <div className="bg-light-surface-container-low border border-light-outline-variant rounded-lg px-gutter-md py-gutter-sm flex items-center gap-gutter-sm">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-primary animate-spin"
                    aria-hidden="true"
                  >
                    progress_activity
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant">
                    Organizando os lançamentos na planilha...
                  </span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Sugestões rápidas + compositor */}
          <div className="p-gutter-md border-t border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-sm">
            {errorMsg && (
              <div
                role="alert"
                className="rounded-md bg-light-error-container border border-light-error/30 px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm text-body-md text-light-on-error-container"
              >
                <span>{errorMsg}</span>
                <button
                  type="button"
                  onClick={() => setErrorMsg(null)}
                  aria-label="Fechar aviso"
                  className="text-light-on-error-container hover:opacity-75"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            )}

            {attachedFile && (
              <div className="flex items-center justify-between gap-gutter-sm px-gutter-md py-1.5 rounded bg-baby-blue-tint border border-baby-blue-soft">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-on-primary-container"
                    aria-hidden="true"
                  >
                    receipt_long
                  </span>
                  <span className="font-label text-label-sm text-light-on-primary-container truncate">
                    {attachedFile.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachedFile(null)}
                  aria-label="Remover anexo"
                  className="text-light-on-primary-container hover:opacity-75"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-gutter-sm">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp.label}
                  type="button"
                  onClick={() => handleQuickPrompt(qp.text)}
                  className="px-3 py-1 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-on-surface-variant hover:bg-baby-blue-tint hover:text-light-on-primary-container hover:border-baby-blue-soft transition-colors duration-state-change whitespace-nowrap"
                >
                  {qp.label}
                </button>
              ))}
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-gutter-sm">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Anexar nota fiscal ou comprovante"
                title="Anexar foto de nota fiscal ou comprovante"
                className="inline-flex items-center justify-center w-10 h-10 rounded bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant transition-colors duration-state-change hover:bg-baby-blue-tint hover:text-light-on-primary-container shrink-0 disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  attach_file
                </span>
              </button>
              <input
                ref={textInputRef}
                type="text"
                value={inputText}
                maxLength={LIMITS.CONTENT_MAX}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Ex.: Padaria R$ 24,50 no débito..."
                className="flex-1 min-w-0 rounded px-gutter-md py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:border-light-primary focus:ring-2 focus:ring-baby-blue-soft focus:outline-none transition-colors duration-state-change"
              />
              <button
                type="submit"
                disabled={submitting || (!inputText.trim() && !attachedFile)}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary font-body transition-colors duration-state-change hover:bg-light-on-primary-container shrink-0 whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  send
                </span>
                <span className="font-label text-label-lg hidden sm:inline">Enviar gasto</span>
              </button>
            </form>
          </div>
        </section>

        {/* Coluna lateral: resumo rápido do dia */}
        <aside className="lg:col-span-4 flex flex-col gap-gutter-md">
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-lg text-light-on-surface-variant">
                Registrado hoje
              </h2>
              <span
                className="material-symbols-outlined text-[20px] text-light-primary"
                aria-hidden="true"
              >
                today
              </span>
            </header>
            <p className="font-mono text-mono-lg text-light-on-surface tabular-nums">
              {formatBRL(todayTotal)}
            </p>
            <p className="font-body text-body-md text-light-on-surface-variant tabular-nums">
              {todayExpenses.length}{' '}
              {todayExpenses.length === 1 ? 'item preenchido' : 'itens preenchidos'} na planilha de
              dezembro.
            </p>
          </article>

          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="text-left bg-baby-blue-tint border border-baby-blue-soft rounded-lg p-gutter-lg flex flex-col gap-gutter-sm transition-colors duration-state-change hover:bg-baby-blue-soft"
          >
            <header className="w-full flex items-center justify-between gap-gutter-sm">
              <h2 className="font-title text-title-md text-light-on-primary-container">
                Ver resumo de dezembro
              </h2>
              <span
                className="material-symbols-outlined text-[20px] text-light-on-primary-container"
                aria-hidden="true"
              >
                arrow_forward
              </span>
            </header>
            <p className="font-body text-body-md text-light-on-primary-container text-balance">
              {budgetPctDiff >= 0
                ? `Você está ${budgetPctDiff}% abaixo do orçamento mensal até agora.`
                : `Você ultrapassou o orçamento mensal em ${Math.abs(budgetPctDiff)}%.`}
            </p>
          </button>
        </aside>
      </div>
    </div>
  );
}
