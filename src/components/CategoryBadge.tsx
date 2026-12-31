import type { ExpenseCategory } from '../types';

export function CategoryBadge({ category }: { category: ExpenseCategory }) {
  let colorClass = 'bg-light-surface-container text-light-on-surface';

  if (category === 'Alimentação') {
    colorClass = 'bg-baby-blue-tint text-light-on-primary-container';
  } else if (category === 'Transporte') {
    colorClass = 'bg-light-secondary-container/30 text-light-on-secondary-container';
  } else if (category === 'Casa') {
    colorClass = 'bg-light-tertiary-container/30 text-light-on-tertiary-container';
  } else if (category === 'Lazer') {
    colorClass = 'bg-baby-blue-soft/60 text-light-on-primary-container';
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm shrink-0 whitespace-nowrap ${colorClass}`}
    >
      {category}
    </span>
  );
}
