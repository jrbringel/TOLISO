import { formatMonthLabel, shiftMonthKey } from '../types';

interface MonthSelectorProps {
  monthKey: string;
  onChange: (nextMonthKey: string) => void;
}

export function MonthSelector({ monthKey, onChange }: MonthSelectorProps) {
  return (
    <div
      className="inline-flex items-center gap-1 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-1 shrink-0"
      role="group"
      aria-label="Selecionar mês"
    >
      <button
        type="button"
        onClick={() => onChange(shiftMonthKey(monthKey, -1))}
        aria-label="Mês anterior"
        className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-baby-blue-tint hover:text-light-on-primary-container transition-colors duration-state-change"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          chevron_left
        </span>
      </button>
      <span className="px-3 font-label text-label-lg text-light-on-surface min-w-[136px] text-center whitespace-nowrap">
        {formatMonthLabel(monthKey)}
      </span>
      <button
        type="button"
        onClick={() => onChange(shiftMonthKey(monthKey, 1))}
        aria-label="Próximo mês"
        className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-baby-blue-tint hover:text-light-on-primary-container transition-colors duration-state-change"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          chevron_right
        </span>
      </button>
    </div>
  );
}
