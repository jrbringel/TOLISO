import { useMemo, useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AppRoute, ExpenseCategory, ExpenseRecord } from '../types';
import {
  CATEGORY_CHART_COLORS,
  EXPENSE_CATEGORIES,
  LIMITS,
  formatBRL,
  formatCompactNumber,
  formatMonthLabel,
  getDaysInMonth,
  parseBrAmount,
} from '../types';
import { CategoryBadge } from './CategoryBadge';
import { MonthSelector } from './MonthSelector';

interface DashboardViewProps {
  expenses: ExpenseRecord[];
  monthKey: string;
  onChangeMonth: (nextMonthKey: string) => void;
  monthlyBudget: number;
  onUpdateBudget: (budget: number) => Promise<void>;
  onNavigate: (route: AppRoute) => void;
}

const WEEK_BAR_COLORS = ['#CAE6FF', '#7CC4FA', '#006493', '#E07A5F'] as const;

export function DashboardView({
  expenses,
  monthKey,
  onChangeMonth,
  monthlyBudget,
  onUpdateBudget,
  onNavigate,
}: DashboardViewProps) {
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState(String(monthlyBudget));
  const [savingBudget, setSavingBudget] = useState(false);

  const monthLabel = formatMonthLabel(monthKey);
  const daysInMonth = getDaysInMonth(monthKey);

  const monthTotal = useMemo(
    () => expenses.reduce((sum, item) => sum + item.amount, 0),
    [expenses],
  );
  const budgetBalance = monthlyBudget - monthTotal;
  const dailyAverage = monthTotal / daysInMonth;
  const budgetPctRemaining =
    monthlyBudget > 0 ? Math.round(((monthlyBudget - monthTotal) / monthlyBudget) * 100) : 0;

  const largestExpense = useMemo(() => {
    if (expenses.length === 0) return null;
    return expenses.reduce((best, cur) => (cur.amount > best.amount ? cur : best), expenses[0]);
  }, [expenses]);

  const donutData = useMemo(() => {
    const totals = new Map<ExpenseCategory, number>();
    for (const item of expenses) {
      totals.set(item.category, (totals.get(item.category) ?? 0) + item.amount);
    }
    return EXPENSE_CATEGORIES.map((cat) => {
      const value = Math.round((totals.get(cat) ?? 0) * 100) / 100;
      const pct = monthTotal > 0 ? Math.round((value / monthTotal) * 1000) / 10 : 0;
      return {
        name: cat,
        value,
        pct,
        color: CATEGORY_CHART_COLORS[cat],
      };
    })
      .filter((entry) => entry.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [expenses, monthTotal]);

  const weeklyChartData = useMemo(() => {
    const weeks = [0, 0, 0, 0];
    for (const item of expenses) {
      const idx = Math.min(3, Math.max(0, item.weekOfMonth - 1));
      weeks[idx] += item.amount;
    }
    return weeks.map((val, i) => ({
      name: `Sem ${i + 1}`,
      total: Math.round(val * 100) / 100,
      color: WEEK_BAR_COLORS[i],
    }));
  }, [expenses]);

  const weeklyPace = monthlyBudget > 0 ? Math.round((monthlyBudget / 4) * 100) / 100 : 0;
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
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Dashboard dos gastos
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant text-balance">
            Visão consolidada da sua planilha de {monthLabel}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm self-start md:self-auto">
          <MonthSelector monthKey={monthKey} onChange={onChangeMonth} />
          <button
            type="button"
            onClick={() => onNavigate('assistente')}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary font-body transition-colors duration-state-change hover:bg-light-on-primary-container whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span className="font-label text-label-lg">Novo gasto</span>
          </button>
        </div>
      </header>

      {/* 4 Indicadores principais */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs h-full">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-sm text-light-on-surface-variant">
              Total em {monthLabel.split(' ')[0]}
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
            className={`font-body text-label-sm ${
              budgetPctRemaining >= 0 ? 'text-light-tertiary' : 'text-light-error'
            }`}
          >
            {budgetPctRemaining >= 0
              ? `${budgetPctRemaining}% abaixo da meta`
              : `${Math.abs(budgetPctRemaining)}% acima da meta`}
          </p>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs h-full">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-sm text-light-on-surface-variant">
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
            <form
              onSubmit={(e) => void handleSaveBudget(e)}
              className="flex items-center gap-1 pt-0.5"
            >
              <input
                type="text"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                aria-label="Meta mensal em reais"
                className="w-24 rounded px-2 py-0.5 bg-light-surface-container-low border border-light-outline-variant font-mono text-label-sm text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingBudget}
                className="px-2 py-0.5 rounded bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-on-primary-container"
              >
                OK
              </button>
              <button
                type="button"
                onClick={() => setEditingBudget(false)}
                className="px-1.5 py-0.5 rounded text-light-on-surface-variant font-label text-label-sm hover:bg-light-surface-container"
              >
                ×
              </button>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-gutter-xs">
              <span className="font-body text-label-sm text-light-on-surface-variant tabular-nums truncate">
                Meta: {formatBRL(monthlyBudget)}
              </span>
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

        <article className="bg-baby-blue-tint border border-baby-blue-soft rounded-lg p-gutter-lg flex flex-col gap-gutter-xs h-full">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-sm text-light-on-primary-container">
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
          <p className="font-body text-label-sm text-light-on-primary-container">
            Baseado em {daysInMonth} dias
          </p>
        </article>

        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs h-full">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-sm text-light-on-surface-variant">
              Maior gasto
            </h2>
            <span
              className="material-symbols-outlined text-[20px] text-terracotta"
              aria-hidden="true"
            >
              trending_up
            </span>
          </header>
          <p className="font-mono text-mono-lg text-light-on-surface tabular-nums">
            {largestExpense ? formatBRL(largestExpense.amount) : formatBRL(0)}
          </p>
          <p className="font-body text-label-sm text-light-on-surface-variant truncate">
            {largestExpense ? largestExpense.description : `${expenses.length} lançamentos`}
          </p>
        </article>
      </section>

      {/* Gráficos: Rosca por categoria + Barras semanais */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
        {/* Gráfico de rosca por categoria */}
        <article className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md h-full">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-title text-title-lg text-light-on-surface">
              Distribuição por categoria
            </h2>
            <span className="font-label text-label-sm text-light-on-surface-variant">
              {monthLabel}
            </span>
          </header>

          {donutData.length === 0 ? (
            <div className="flex-1 min-h-[240px] flex items-center justify-center text-center font-body text-body-md text-light-on-surface-variant">
              Sem dados neste mês para exibir o gráfico de rosca.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md items-center flex-1">
              <div className="sm:col-span-6 h-[220px] relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={62}
                      outerRadius={88}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {donutData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: unknown) => [formatBRL(Number(val) || 0), 'Total']}
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #C0C7D0',
                        fontSize: '13px',
                        fontFamily: '"IBM Plex Sans", system-ui, sans-serif',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Total
                  </span>
                  <span className="font-mono text-mono-md text-light-on-surface tabular-nums font-semibold">
                    {formatBRL(monthTotal)}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-6 flex flex-col gap-gutter-sm">
                {donutData.map((entry) => (
                  <div
                    key={entry.name}
                    className="flex items-center justify-between gap-gutter-sm py-1 border-b border-light-outline-variant/60 last:border-b-0"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0"
                        style={{ backgroundColor: entry.color }}
                        aria-hidden="true"
                      />
                      <span className="font-body text-body-md text-light-on-surface truncate">
                        {entry.name}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-mono-md text-light-on-surface tabular-nums">
                        {formatBRL(entry.value)}
                      </div>
                      <div className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                        {entry.pct.toFixed(1).replace('.', ',')}%
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </article>

        {/* Gastos por semana (Recharts) */}
        <article className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md h-full">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-title text-title-lg text-light-on-surface">Gastos por semana</h2>
            <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
              Meta semanal: {formatBRL(weeklyPace)}
            </span>
          </header>

          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={weeklyChartData}
                margin={{ top: 16, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E0E2E7" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#40484F', fontSize: 12, fontFamily: '"IBM Plex Sans", system-ui, sans-serif' }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatCompactNumber(Number(v) || 0)}
                  tick={{ fill: '#40484F', fontSize: 12, fontFamily: '"IBM Plex Sans", system-ui, sans-serif' }}
                  width={56}
                />
                <Tooltip
                  cursor={{ fill: '#E6F2FF', opacity: 0.45 }}
                  formatter={(val: unknown) => [formatBRL(Number(val) || 0), 'Gasto']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #C0C7D0',
                    fontSize: '13px',
                    fontFamily: '"IBM Plex Sans", system-ui, sans-serif',
                  }}
                />
                {weeklyPace > 0 && (
                  <ReferenceLine
                    y={weeklyPace}
                    stroke="#006A60"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                  />
                )}
                <Bar dataKey="total" radius={[6, 6, 0, 0]} maxBarSize={56}>
                  {weeklyChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>

      {/* Últimos lançamentos */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm">
          <h2 className="font-title text-title-lg text-light-on-surface">
            Últimos lançamentos de {monthLabel}
          </h2>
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
              Nenhum lançamento em {monthLabel}. Clique em &ldquo;Novo gasto&rdquo; para começar.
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
