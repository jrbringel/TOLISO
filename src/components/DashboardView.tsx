import { useMemo, useState, type FormEvent } from 'react';
import type { AppRoute, ExpenseRecord } from '../types';
import {
  DEFAULT_MONTH_LABEL,
  LIMITS,
  formatBRL,
  formatCompactNumber,
  getDashboardCategoryBucket,
  parseBrAmount,
} from '../types';
import { CategoryBadge } from './CategoryBadge';

interface DashboardViewProps {
  expenses: ExpenseRecord[];
  monthlyBudget: number;
  onUpdateBudget: (budget: number) => Promise<void>;
  onNavigate: (route: AppRoute) => void;
}

const BUCKET_META = [
  { key: 'Casa e Moradia', colorClass: 'bg-light-primary' },
  { key: 'Alimentação', colorClass: 'bg-baby-blue' },
  { key: 'Transporte', colorClass: 'bg-terracotta' },
  { key: 'Saúde e Lazer', colorClass: 'bg-sage-teal' },
] as const;

const WEEK_BAR_COLORS = [
  'bg-baby-blue-soft',
  'bg-baby-blue',
  'bg-light-primary',
  'bg-terracotta',
] as const;

export function DashboardView({
  expenses,
  monthlyBudget,
  onUpdateBudget,
  onNavigate,
}: DashboardViewProps) {
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState(String(monthlyBudget));
  const [savingBudget, setSavingBudget] = useState(false);

  const monthTotal = useMemo(
    () => expenses.reduce((sum, item) => sum + item.amount, 0),
    [expenses],
  );
  const budgetBalance = monthlyBudget - monthTotal;
  const dailyAverage = monthTotal / 31;
  const budgetPctRemaining =
    monthlyBudget > 0 ? Math.round(((monthlyBudget - monthTotal) / monthlyBudget) * 100) : 0;

  const categoryBuckets = useMemo(() => {
    const totals: Record<string, number> = {
      'Casa e Moradia': 0,
      Alimentação: 0,
      Transporte: 0,
      'Saúde e Lazer': 0,
    };
    for (const item of expenses) {
      const bucket = getDashboardCategoryBucket(item.category);
      totals[bucket] = (totals[bucket] ?? 0) + item.amount;
    }
    return BUCKET_META.map((meta) => {
      const amount = totals[meta.key] ?? 0;
      const pct = monthTotal > 0 ? Math.round((amount / monthTotal) * 100) : 0;
      return { ...meta, amount, pct };
    });
  }, [expenses, monthTotal]);

  const weeklyTotals = useMemo(() => {
    const weeks = [0, 0, 0, 0];
    for (const item of expenses) {
      const idx = Math.min(3, Math.max(0, item.weekOfMonth - 1));
      weeks[idx] += item.amount;
    }
    const maxVal = Math.max(...weeks, 1);
    return weeks.map((val, i) => ({
      label: `Sem ${i + 1}`,
      amount: val,
      heightPct: val > 0 ? Math.max(12, Math.round((val / maxVal) * 95)) : 4,
      colorClass: WEEK_BAR_COLORS[i],
    }));
  }, [expenses]);

  const recentExpenses = useMemo(() => expenses.slice(0, 5), [expenses]);

  const handleSaveBudget = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseBrAmount(budgetInput);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > LIMITS.MAX_BUDGET) return;
    setSavingBudget(true);
    try {
      await onUpdateBudget(parsed);
      setEditingBudget(false);
    } finally {
      setSavingBudget(false);
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto flex flex-col gap-gutter-lg animate-screen-enter">
      {/* Cabeçalho */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Dashboard dos gastos
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant text-balance">
            Visão consolidada da sua planilha de dezembro de 2026.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('assistente')}
          className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary font-body transition-colors duration-state-change hover:bg-light-on-primary-container self-start sm:self-auto whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add
          </span>
          <span className="font-label text-label-lg">Novo gasto</span>
        </button>
      </header>

      {/* Indicadores principais */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm h-full">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-lg text-light-on-surface-variant">
              Total em dezembro
            </h2>
            <span
              className="material-symbols-outlined text-[20px] text-light-primary"
              aria-hidden="true"
            >
              account_balance_wallet
            </span>
          </header>
          <p className="font-mono text-mono-lg text-light-on-surface tabular-nums">
            {formatBRL(monthTotal)}
          </p>
          <p
            className={`font-body text-body-md ${
              budgetPctRemaining >= 0 ? 'text-light-tertiary' : 'text-light-error'
            }`}
          >
            {budgetPctRemaining >= 0
              ? `${budgetPctRemaining}% abaixo da meta mensal`
              : `${Math.abs(budgetPctRemaining)}% acima da meta mensal`}
          </p>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm h-full">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-lg text-light-on-surface-variant">
              Saldo do orçamento
            </h2>
            <span
              className="material-symbols-outlined text-[20px] text-light-tertiary"
              aria-hidden="true"
            >
              savings
            </span>
          </header>
          <p
            className={`font-mono text-mono-lg tabular-nums ${
              budgetBalance >= 0 ? 'text-light-on-surface' : 'text-light-error'
            }`}
          >
            {formatBRL(budgetBalance)}
          </p>
          {editingBudget ? (
            <form onSubmit={(e) => void handleSaveBudget(e)} className="flex items-center gap-gutter-xs">
              <input
                type="text"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                aria-label="Meta mensal em reais"
                className="w-28 rounded px-2 py-1 bg-light-surface-container-low border border-light-outline-variant font-mono text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingBudget}
                className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-on-primary-container"
              >
                Salvar
              </button>
              <button
                type="button"
                onClick={() => setEditingBudget(false)}
                className="px-2 py-1 rounded text-light-on-surface-variant font-label text-label-sm hover:bg-light-surface-container"
              >
                Cancelar
              </button>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-gutter-sm">
              <p className="font-body text-body-md text-light-on-surface-variant tabular-nums">
                Meta mensal: {formatBRL(monthlyBudget)}
              </p>
              <button
                type="button"
                onClick={() => {
                  setBudgetInput(monthlyBudget.toFixed(2).replace('.', ','));
                  setEditingBudget(true);
                }}
                className="font-label text-label-sm text-light-primary hover:underline shrink-0"
              >
                Editar
              </button>
            </div>
          )}
        </article>

        <article className="bg-baby-blue-tint border border-baby-blue-soft rounded-lg p-gutter-lg flex flex-col gap-gutter-sm h-full">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-lg text-light-on-primary-container">
              Média diária
            </h2>
            <span
              className="material-symbols-outlined text-[20px] text-light-on-primary-container"
              aria-hidden="true"
            >
              calendar_today
            </span>
          </header>
          <p className="font-mono text-mono-lg text-light-on-primary-container tabular-nums">
            {formatBRL(dailyAverage)}
          </p>
          <p className="font-body text-body-md text-light-on-primary-container">
            Baseado em 31 dias
          </p>
        </article>
      </section>

      {/* Gráficos: Categorias + Evolução Semanal */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
        {/* Gastos por categoria */}
        <article className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-lg h-full">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-title text-title-lg text-light-on-surface">
              Gastos por categoria
            </h2>
            <span className="font-label text-label-sm text-light-on-surface-variant">
              {DEFAULT_MONTH_LABEL}
            </span>
          </header>

          <div className="flex flex-col gap-gutter-md">
            {categoryBuckets.map((bucket) => (
              <div key={bucket.key} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-body text-body-md text-light-on-surface">
                    {bucket.key}
                  </span>
                  <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                    {formatBRL(bucket.amount)}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-light-surface-container overflow-hidden">
                  <div
                    className={`h-full rounded-full ${bucket.colorClass} transition-all duration-300`}
                    style={{ width: `${bucket.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </article>

        {/* Evolução semanal */}
        <article className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-lg h-full">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-title text-title-lg text-light-on-surface">Gastos por semana</h2>
            <span className="font-label text-label-sm text-light-on-surface-variant">Em R$</span>
          </header>

          <div className="grid grid-cols-4 gap-gutter-md items-end h-44 pt-gutter-md border-b border-light-outline-variant pb-gutter-sm">
            {weeklyTotals.map((week) => (
              <div key={week.label} className="flex flex-col items-center gap-gutter-xs h-full justify-end">
                <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                  {formatCompactNumber(week.amount)}
                </span>
                <div
                  className={`w-full max-w-[44px] rounded-t ${week.colorClass} transition-all duration-300`}
                  style={{ height: `${week.heightPct}%` }}
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-4 gap-gutter-md text-center">
            {weeklyTotals.map((week) => (
              <span
                key={`${week.label}-lbl`}
                className="font-label text-label-sm text-light-on-surface-variant"
              >
                {week.label}
              </span>
            ))}
          </div>
        </article>
      </section>

      {/* Últimos lançamentos */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm">
          <h2 className="font-title text-title-lg text-light-on-surface">Últimos lançamentos</h2>
          <button
            type="button"
            onClick={() => onNavigate('planilha')}
            className="font-label text-label-lg text-light-primary hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            Abrir planilha completa
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </header>
        <div className="overflow-x-auto">
          {recentExpenses.length === 0 ? (
            <div className="px-gutter-lg py-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
              Nenhum lançamento registrado ainda. Clique em &ldquo;Novo gasto&rdquo; para começar.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <tbody className="divide-y divide-light-outline-variant">
                {recentExpenses.map((row) => (
                  <tr
                    key={row.id}
                    className="transition-colors duration-state-change hover:bg-baby-blue-tint/50"
                  >
                    <td className="px-gutter-lg py-gutter-sm whitespace-nowrap">
                      <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                        {row.date}
                      </span>
                    </td>
                    <td className="px-gutter-lg py-gutter-sm">
                      <span className="font-body text-body-md text-light-on-surface">
                        {row.description}
                      </span>
                    </td>
                    <td className="px-gutter-lg py-gutter-sm">
                      <CategoryBadge category={row.category} />
                    </td>
                    <td className="px-gutter-lg py-gutter-sm text-right whitespace-nowrap">
                      <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                        {formatBRL(row.amount)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
