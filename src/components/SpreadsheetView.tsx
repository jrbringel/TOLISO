import { useMemo, useState, type FormEvent } from 'react';
import type { AppRoute, ExpenseCategory, ExpenseRecord } from '../types';
import {
  EXPENSE_CATEGORIES,
  LIMITS,
  compareBrDates,
  formatBRL,
  formatMonthLabel,
  getDefaultDateForMonth,
  parseBrAmount,
} from '../types';
import { exportExpensesToExcel } from '../utils/excelExport';
import { CategoryBadge } from './CategoryBadge';
import { MonthSelector } from './MonthSelector';

interface SpreadsheetViewProps {
  expenses: ExpenseRecord[];
  monthKey: string;
  onChangeMonth: (nextMonthKey: string) => void;
  monthlyBudget: number;
  onAddManualExpense: (input: {
    description: string;
    category: ExpenseCategory;
    amount: number;
    date: string;
  }) => Promise<void>;
  onUpdateExpense: (
    id: string,
    input: {
      description: string;
      category: ExpenseCategory;
      amount: number;
      date: string;
    },
  ) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
  onSeedSampleData: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
  seeding: boolean;
}

const FILTER_CATEGORIES = ['Todas', ...EXPENSE_CATEGORIES] as const;

type SortField = 'date' | 'description' | 'category' | 'amount';
type SortDir = 'asc' | 'desc';

export function SpreadsheetView({
  expenses,
  monthKey,
  onChangeMonth,
  monthlyBudget,
  onAddManualExpense,
  onUpdateExpense,
  onDeleteExpense,
  onSeedSampleData,
  onNavigate,
  seeding,
}: SpreadsheetViewProps) {
  const monthLabel = formatMonthLabel(monthKey);
  const defaultDate = getDefaultDateForMonth(monthKey);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('Todas');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const [showAddForm, setShowAddForm] = useState(false);
  const [exportToastFile, setExportToastFile] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [newDesc, setNewDesc] = useState('');
  const [newCat, setNewCat] = useState<ExpenseCategory>('Alimentação');
  const [newVal, setNewVal] = useState('');
  const [newDate, setNewDate] = useState(defaultDate);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDesc, setEditDesc] = useState('');
  const [editCat, setEditCat] = useState<ExpenseCategory>('Alimentação');
  const [editVal, setEditVal] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editSaving, setEditSaving] = useState(false);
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

  const filteredAndSortedExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = expenses.filter((row) => {
      const matchCat = activeCategory === 'Todas' || row.category === activeCategory;
      const matchQuery =
        !q ||
        row.description.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.source.toLowerCase().includes(q) ||
        row.date.includes(q);
      return matchCat && matchQuery;
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'date') cmp = compareBrDates(a.date, b.date);
      else if (sortField === 'amount') cmp = a.amount - b.amount;
      else if (sortField === 'category') cmp = a.category.localeCompare(b.category, 'pt-BR');
      else cmp = a.description.localeCompare(b.description, 'pt-BR');
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [expenses, activeCategory, searchQuery, sortField, sortDir]);

  const filteredSubtotal = useMemo(
    () => filteredAndSortedExpenses.reduce((sum, item) => sum + item.amount, 0),
    [filteredAndSortedExpenses],
  );

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'amount' || field === 'date' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return (
        <span
          className="material-symbols-outlined text-[14px] opacity-40"
          aria-hidden="true"
        >
          unfold_more
        </span>
      );
    }
    return (
      <span
        className="material-symbols-outlined text-[14px] text-light-primary"
        aria-hidden="true"
      >
        {sortDir === 'asc' ? 'arrow_upward' : 'arrow_downward'}
      </span>
    );
  };

  const handleExportExcel = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const fileName = await exportExpensesToExcel({
        expenses: filteredAndSortedExpenses,
        monthKey,
        monthlyBudget,
      });
      setExportToastFile(fileName);
    } finally {
      setExporting(false);
    }
  };

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const desc = newDesc.trim().slice(0, LIMITS.DESCRIPTION_MAX);
    const amount = parseBrAmount(newVal);
    const date = /^[0-9]{2}\/[0-9]{2}\/[0-9]{4}$/.test(newDate.trim())
      ? newDate.trim()
      : defaultDate;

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
      setNewDate(defaultDate);
      setShowAddForm(false);
    } catch {
      setFormError('Não foi possível salvar a linha. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (row: ExpenseRecord) => {
    setPendingDeleteId(null);
    setEditingId(row.id);
    setEditDesc(row.description);
    setEditCat(row.category);
    setEditVal(row.amount.toFixed(2).replace('.', ','));
    setEditDate(row.date);
  };

  const handleSaveEdit = async (id: string) => {
    const desc = editDesc.trim().slice(0, LIMITS.DESCRIPTION_MAX);
    const amount = parseBrAmount(editVal);
    if (!desc || !Number.isFinite(amount) || amount <= 0 || amount > LIMITS.MAX_AMOUNT) return;
    if (!/^[0-9]{2}\/[0-9]{2}\/[0-9]{4}$/.test(editDate.trim())) return;

    setEditSaving(true);
    try {
      await onUpdateExpense(id, {
        description: desc,
        category: editCat,
        amount,
        date: editDate.trim(),
      });
      setEditingId(null);
    } finally {
      setEditSaving(false);
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto flex flex-col gap-gutter-lg animate-screen-enter">
      {/* Cabeçalho */}
      <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Planilha de {monthLabel}
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Clique nos títulos para ordenar, edite direto na linha ou exporte em Excel formatado.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <MonthSelector monthKey={monthKey} onChange={onChangeMonth} />
          <button
            type="button"
            onClick={() => void handleExportExcel()}
            disabled={exporting || filteredAndSortedExpenses.length === 0}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm min-h-[40px] rounded bg-baby-blue-tint text-light-on-primary-container border border-baby-blue-soft font-body transition-colors duration-state-change hover:bg-baby-blue-soft whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {exporting ? 'progress_activity' : 'download'}
            </span>
            <span className="font-label text-label-lg">
              {exporting ? 'Gerando...' : 'Exportar Excel (.xlsx)'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setNewDate(defaultDate);
              setShowAddForm((prev) => !prev);
            }}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary font-body transition-colors duration-state-change hover:bg-light-on-primary-container whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {showAddForm ? 'close' : 'add'}
            </span>
            <span className="font-label text-label-lg">
              {showAddForm ? 'Fechar' : 'Adicionar linha'}
            </span>
          </button>
        </div>
      </header>

      {/* Toast de exportação */}
      {exportToastFile && (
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
              {exportToastFile} exportado com 3 abas (Resumo, Lançamentos e Por Semana) e fórmulas.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setExportToastFile(null)}
            aria-label="Fechar aviso"
            className="text-light-on-tertiary-container hover:opacity-75"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      {/* Faixa de resumo */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md items-stretch">
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-xs h-full">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Total em {monthLabel}
          </span>
          <span className="font-mono text-mono-lg text-light-on-surface tabular-nums">
            {formatBRL(totalAmount)}
          </span>
        </article>
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-xs h-full">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Lançamentos no mês
          </span>
          <span className="font-mono text-mono-lg text-light-on-surface tabular-nums">
            {expenses.length} {expenses.length === 1 ? 'registro' : 'registros'}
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

      {/* Barra de filtro e formulário rápido */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-md">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-gutter-md">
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
              placeholder="Buscar descrição, data ou origem..."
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
            {formError && <p className="font-body text-body-md text-light-error">{formError}</p>}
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
                  placeholder={defaultDate}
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
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
        {expenses.length === 0 ? (
          <div className="p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-md">
            <div className="w-12 h-12 rounded-full bg-baby-blue-tint text-light-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                table_chart
              </span>
            </div>
            <div className="max-w-md flex flex-col gap-gutter-xs">
              <h2 className="font-title text-title-md text-light-on-surface">
                Nenhum gasto em {monthLabel}
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Adicione uma linha manualmente, envie um comprovante no assistente ou mude o mês
                acima.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
              {monthKey === '2026-12' && (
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
              )}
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
        ) : filteredAndSortedExpenses.length === 0 ? (
          <div className="p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
            Nenhum lançamento encontrado para o filtro atual.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm">
                      <button
                        type="button"
                        onClick={() => toggleSort('date')}
                        className="inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap"
                      >
                        Data {renderSortIcon('date')}
                      </button>
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm">
                      <button
                        type="button"
                        onClick={() => toggleSort('description')}
                        className="inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap"
                      >
                        Descrição {renderSortIcon('description')}
                      </button>
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm">
                      <button
                        type="button"
                        onClick={() => toggleSort('category')}
                        className="inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap"
                      >
                        Categoria {renderSortIcon('category')}
                      </button>
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm">
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        Origem
                      </span>
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('amount')}
                        className="inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap ml-auto"
                      >
                        Valor {renderSortIcon('amount')}
                      </button>
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm text-right w-24">
                      <span className="sr-only">Ações</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredAndSortedExpenses.map((row) =>
                    editingId === row.id ? (
                      <tr key={row.id} className="bg-baby-blue-tint/40">
                        <td className="px-gutter-md py-2 whitespace-nowrap">
                          <input
                            type="text"
                            maxLength={10}
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="w-28 rounded px-2 py-1 bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-md tabular-nums focus:border-light-primary focus:outline-none"
                          />
                        </td>
                        <td className="px-gutter-md py-2">
                          <input
                            type="text"
                            maxLength={LIMITS.DESCRIPTION_MAX}
                            value={editDesc}
                            onChange={(e) => setEditDesc(e.target.value)}
                            className="w-full min-w-[160px] rounded px-2 py-1 bg-light-surface-container-lowest border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                          />
                        </td>
                        <td className="px-gutter-md py-2">
                          <select
                            value={editCat}
                            onChange={(e) => setEditCat(e.target.value as ExpenseCategory)}
                            className="rounded px-2 py-1 bg-light-surface-container-lowest border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                          >
                            {EXPENSE_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-gutter-md py-2 whitespace-nowrap">
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            {row.source}
                          </span>
                        </td>
                        <td className="px-gutter-md py-2 text-right whitespace-nowrap">
                          <input
                            type="text"
                            value={editVal}
                            onChange={(e) => setEditVal(e.target.value)}
                            className="w-24 rounded px-2 py-1 text-right bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-md tabular-nums focus:border-light-primary focus:outline-none"
                          />
                        </td>
                        <td className="px-gutter-md py-2 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={editSaving}
                              onClick={() => void handleSaveEdit(row.id)}
                              className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-primary text-light-on-primary hover:bg-light-on-primary-container"
                              aria-label="Salvar alteração"
                            >
                              <span
                                className="material-symbols-outlined text-[16px]"
                                aria-hidden="true"
                              >
                                check
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-light-surface-container"
                              aria-label="Cancelar edição"
                            >
                              <span
                                className="material-symbols-outlined text-[16px]"
                                aria-hidden="true"
                              >
                                close
                              </span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ) : (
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
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEdit(row)}
                                aria-label={`Editar ${row.description}`}
                                className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-baby-blue-tint hover:text-light-on-primary-container transition-colors duration-state-change"
                              >
                                <span
                                  className="material-symbols-outlined text-[18px]"
                                  aria-hidden="true"
                                >
                                  edit
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(row.id)}
                                aria-label={`Excluir ${row.description}`}
                                className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-light-error-container hover:text-light-on-error-container transition-colors duration-state-change"
                              >
                                <span
                                  className="material-symbols-outlined text-[18px]"
                                  aria-hidden="true"
                                >
                                  delete
                                </span>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
            <footer className="px-gutter-md py-gutter-sm border-t border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                Exibindo {filteredAndSortedExpenses.length} de {expenses.length}{' '}
                {expenses.length === 1 ? 'lançamento' : 'lançamentos'}
              </span>
              <span className="font-mono text-mono-md text-light-on-surface tabular-nums font-semibold">
                Subtotal: {formatBRL(filteredSubtotal)}
              </span>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
