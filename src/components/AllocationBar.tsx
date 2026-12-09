import { activeCategoriesOf, categoryLabel, percentOf } from '../engine/index.js';
import type { Category, Plan } from '../schemas/index.js';

export const SWATCH_CLASS: Record<Category, string> = {
  venue: 'sw-venue',
  catering: 'sw-catering',
  decor: 'sw-decor',
  photography: 'sw-photography',
  entertainment: 'sw-entertainment',
  invitations: 'sw-invitations',
  transportation: 'sw-transportation',
  logistics: 'sw-logistics',
  misc: 'sw-misc',
  contingency: 'sw-contingency',
};

export function AllocationBar({ plan }: { plan: Plan }) {
  const active = activeCategoriesOf(plan);
  const pctOf = (c: Category) => percentOf(plan.allocation[c], plan.totalBudget);
  const parts = active.map((c, i) => ({
    category: c,
    label: categoryLabel(plan.occasion, c),
    pct: pctOf(c),
    x: active.slice(0, i).reduce((sum, before) => sum + pctOf(before), 0),
  }));
  const summary = parts.map((p) => `${p.label} ${p.pct}%`).join(', ');

  return (
    <div>
      <div className="h-3.5 w-full overflow-hidden rounded-full bg-line/80 shadow-inner">
        <svg
          role="img"
          aria-label={`Budget split: ${summary}`}
          viewBox="0 0 100 1"
          preserveAspectRatio="none"
          className="block h-full w-full"
        >
          {parts.map((p) => (
            <rect
              key={p.category}
              x={p.x}
              y={0}
              width={p.pct}
              height={1}
              className={SWATCH_CLASS[p.category]}
            />
          ))}
        </svg>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4">
        {parts.map((p) => (
          <li
            key={p.category}
            className="flex items-center gap-2 rounded-lg border border-line/60 bg-paper/50 px-2.5 py-1.5"
          >
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 shrink-0 rounded-full shadow-sm ${SWATCH_CLASS[p.category]}`}
            />
            <span className="truncate font-semibold text-ink">{p.label}</span>
            <span className="tabular ml-auto font-medium text-ink-soft">{p.pct}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
