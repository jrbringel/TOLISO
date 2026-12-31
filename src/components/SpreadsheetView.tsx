import { useMemo, useState, type FormEvent } from 'react';
import type { AppRoute, ExpenseCategory, ExpenseRecord } from '../types';
import {
  DEFAULT_MONTH_LABEL,
  DEFAULT_TODAY_BR,
  EXPENSE_CATEGORIES,
  LIMITS,
  formatBRL,
  parseBrAmount,
} from '../types';
import { CategoryBadge } from './CategoryBadge';

interface SpreadsheetViewProps {
  expenses: ExpenseRecord[];
  onAddManualExpense: (input: {
    description: string;
    category: ExpenseCategory;
    amount: number;
    date: string;
  }) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
  onSeedSampleData: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
  seeding: boolean;
}

const FILTER_CATEGORIES = ['Todas', 'Alimentação', 'Casa', 'Transporte', 'Saúde'] as const;

export function SpreadsheetView({
  expenses,
  onAddManualExpense,
  onDeleteExpense,
  onSeedSampleData,
  onNavigate,
  seeding,
}: SpreadsheetViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('Todas');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showExportToast, setShowExportToast] = useState(false);
  const [newDesc, setNewDesc] = useState('');
  const [newCat, setNewCat] = useState<ExpenseCategory>('Alimentação');
  const [newVal, setNewVal] = useState('');
  const [newDate, setNewDate] = useState(DEFAULT_TODAY_BR);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const totalAmount = useMemo(
    () => expenses.reduce((sum, item) => sum + item.amount, 0),
    [expenses],
  );

  const topCategory = useMemo(() => {
    if (expenses.length === 0 || totalAmount === 0) {
      return { name: '—', pct: 0 };
    }
    const map = new Map<string, number>();
    for (const item of expenses) {
      map.set(item.category, (map.get(item.category) ?? 0) + item.amount);
    }
    let bestName = '—';
    let bestVal = 0;
    for (const [name, val] of map.entries()) {
      if (val > bestVal) {
        bestVal = val;
        bestName = name;
      }
    }
    return {
      name: bestName === 'Casa' ? 'Moradia' : bestName,
      pct: Math.round((bestVal / totalAmount) * 1000) / 10,
    };
  }, [expenses, totalAmount]);

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((row) => {
      const matchCat = activeCategory === 'Todas' || row.category === activeCategory;
      const matchQuery =
        !q ||
        row.description.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.source.toLowerCase().includes(q) ||
        row.date.includes(q);
      return matchCat && matchQuery;
    });
  }, [expenses, activeCategory, searchQuery]);

  const handleExportCsv = () => {
    const header = ['Data', 'Descrição', 'Categoria', 'Origem', 'Valor (R$)'];
    const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = filteredExpenses.map((r) => [
      r.date,
      r.description,
      r.category,
      r.source,
      r.amount.toFixed(2).replace('.', ','),
    ]);
    const csvContent =
      '\uFEFF' + [header, ...rows].map((line) => line.map(escapeCell).join(';')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Planilha_Dezembro_2026.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setShowExportToast(true);
  };

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const desc = newDesc.trim().slice(0, LIMITS.DESCRIPTION_MAX);
    const amount = parseBrAmount(newVal);
    const date = /^[0-9]{2}\/[0-9]{2}\/[0-9]{4}$/.test(newDate.trim())
      ? newDate.trim()
      : DEFAULT_TODAY_BR;

    if (!desc) {
      setFormError('Informe uma descrição para o lançamento.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > LIMITS.MAX_AMOUNT) {
      setFormError('Informe um valor positivo válido em reais (ex.: 45,00).');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await onAddManualExpense({ description: desc, category: newCat, amount, date });
      setNewDesc('');
      setNewVal('');
      setNewDate(DEFAULT_TODAY_BR);
      setShowAddForm(false);
    } catch {
      setFormError('Não foi possível salvar a linha. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto flex flex-col gap-gutter-lg animate-screen-enter">
      {/* Cabeçalho */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Planilha de {DEFAULT_MONTH_LABEL}
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Lançamentos preenchidos automaticamente a partir das suas mensagens ao assistente.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredExpenses.length === 0}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm min-h-[40px] rounded bg-baby-blue-tint text-light-on-primary-container border border-baby-blue-soft font-body transition-colors duration-state-change hover:bg-baby-blue-soft whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              download
            </span>
            <span className="font-label text-label-lg">Exportar planilha</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary font-body transition-colors duration-state-change hover:bg-light-on-primary-container whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {showAddForm ? 'close' : 'add'}
            </span>
            <span className="font-label text-label-lg">
              {showAddForm ? 'Fechar formulário' : 'Adicionar linha'}
            </span>
          </button>
        </div>
      </header>

      {/* Toast de exportação */}
      {showExportToast && (
        <div
          role="status"
          className="bg-light-tertiary-container/30 border border-light-tertiary-container rounded-md px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm"
        >
          <div className="flex items-center gap-gutter-sm">
            <span
              className="material-symbols-outlined text-[18px] text-light-on-tertiary-container"
              aria-hidden="true"
            >
              check_circle
            </span>
            <span className="font-body text-body-md text-light-on-tertiary-container">
              Planilha_Dezembro_2026.csv pronta para exportação.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowExportToast(false)}
            aria-label="Fechar aviso"
            className="text-light-on-tertiary-container hover:opacity-75"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      {/* Faixa de resumo da planilha */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md items-stretch">
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-xs h-full">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Total preenchido
          </span>
          <span className="font-mono text-mono-lg text-light-on-surface tabular-nums">
            {formatBRL(totalAmount)}
          </span>
        </article>
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-xs h-full">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Linhas na planilha
          </span>
          <span className="font-mono text-mono-lg text-light-on-surface tabular-nums">
            {expenses.length} {expenses.length === 1 ? 'recente' : 'recentes'}
          </span>
        </article>
        <article className="bg-baby-blue-tint border border-baby-blue-soft rounded-lg p-gutter-md flex flex-col gap-gutter-xs h-full">
          <span className="font-label text-label-sm text-light-on-primary-container">
            Maior categoria
          </span>
          <span className="font-title text-title-md text-light-on-primary-container tabular-nums">
            {topCategory.name === '—'
              ? 'Sem lançamentos'
              : `${topCategory.name} (${topCategory.pct.toFixed(1).replace('.', ',')}%)`}
          </span>
        </article>
      </section>

      {/* Barra de filtro e formulário rápido de nova linha */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-gutter-md">
          <div className="relative flex-1 max-w-sm">
            <span
              className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por descrição ou categoria..."
              className="w-full rounded pl-10 pr-gutter-md py-gutter-sm bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:border-light-primary focus:ring-2 focus:ring-baby-blue-soft focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-gutter-xs">
            {FILTER_CATEGORIES.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3 py-1.5 rounded-full font-label text-label-sm transition-colors duration-state-change whitespace-nowrap ${
                    active
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-baby-blue-tint'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Formulário inline de nova linha */}
        {showAddForm && (
          <form
            onSubmit={(e) => void handleAddSubmit(e)}
            className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-sm"
          >
            {formError && (
              <p className="font-body text-body-md text-light-error">{formError}</p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm items-end">
              <label className="sm:col-span-4 flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Descrição
                </span>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.DESCRIPTION_MAX}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Ex.: Padaria Real"
                  className="rounded px-3 py-2 bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </label>
              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Data
                </span>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  placeholder="31/12/2026"
                  className="rounded px-3 py-2 bg-light-surface-container-low border border-light-outline-variant text-body-md font-mono text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                />
              </label>
              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Categoria
                </span>
                <select
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value as ExpenseCategory)}
                  className="rounded px-3 py-2 bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Valor (R$)
                </span>
                <input
                  type="text"
                  required
                  value={newVal}
                  onChange={(e) => setNewVal(e.target.value)}
                  placeholder="45,00"
                  className="rounded px-3 py-2 bg-light-surface-container-low border border-light-outline-variant text-body-md font-mono text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
                />
              </label>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full px-4 py-2 min-h-[40px] rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-on-primary-container transition-colors duration-state-change disabled:opacity-60"
                >
                  {saving ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* Tabela da planilha */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto">
        {expenses.length === 0 ? (
          <div className="p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-md">
            <div className="w-12 h-12 rounded-full bg-baby-blue-tint text-light-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                table_chart
              </span>
            </div>
            <div className="max-w-md flex flex-col gap-gutter-xs">
              <h2 className="font-title text-title-md text-light-on-surface">
                Sua planilha ainda está vazia
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Adicione linhas manualmente, converse com o assistente ou carregue os exemplos de
                dezembro.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
              <button
                type="button"
                disabled={seeding}
                onClick={() => void onSeedSampleData()}
                className="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm min-h-[40px] rounded bg-baby-blue-tint text-light-on-primary-container border border-baby-blue-soft font-label text-label-lg hover:bg-baby-blue-soft transition-colors duration-state-change disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  playlist_add
                </span>
                <span>{seeding ? 'Carregando...' : 'Carregar exemplos de dezembro'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('assistente')}
                className="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-on-primary-container transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  chat_bubble
                </span>
                <span>Abrir assistente</span>
              </button>
            </div>
          </div>
        ) : filteredExpenses.length === 0 ? (
          <div className="p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
            Nenhum lançamento encontrado para o filtro atual.
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-light-surface-container-low border-b border-light-outline-variant">
                <th scope="col" className="px-gutter-md py-gutter-sm">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Data
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Descrição
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Categoria
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Origem
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm text-right">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Valor
                  </span>
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm text-right w-16">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredExpenses.map((row) => (
                <tr
                  key={row.id}
                  className="transition-colors duration-state-change hover:bg-baby-blue-tint/50"
                >
                  <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                    <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                      {row.date}
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-sm">
                    <span className="font-body text-body-md text-light-on-surface">
                      {row.description}
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-sm">
                    <CategoryBadge category={row.category} />
                  </td>
                  <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      {row.source}
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-sm text-right whitespace-nowrap">
                    <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                      {formatBRL(row.amount)}
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-sm text-right whitespace-nowrap">
                    {pendingDeleteId === row.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            void onDeleteExpense(row.id);
                            setPendingDeleteId(null);
                          }}
                          className="font-label text-label-sm text-light-error hover:underline px-1"
                        >
                          Remover
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(null)}
                          className="font-label text-label-sm text-light-on-surface-variant hover:underline px-1"
                        >
                          Não
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(row.id)}
                        aria-label={`Excluir ${row.description}`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-light-error-container hover:text-light-on-error-container transition-colors duration-state-change"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
