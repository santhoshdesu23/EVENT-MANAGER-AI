import { formatINR, toLakh, type BudgetStatus } from '../engine/index.js';
import type { Plan } from '../schemas/index.js';
import { AllocationBar } from './AllocationBar.js';
import { SectionRegenerateBar } from './SectionRegenerateBar.js';

export function BudgetSummaryCard({
  plan,
  status,
  categoryCount,
  allocatedTotal,
  today,
  onReplacePlan,
}: {
  plan: Plan;
  status: BudgetStatus;
  categoryCount: number;
  allocatedTotal: number;
  today: string;
  onReplacePlan: (next: Plan) => void;
}) {
  const remainingUncommitted = Math.max(0, status.total - status.committed);

  return (
    <section className="card" aria-labelledby="summary-h">
      <div className="flex items-center justify-between gap-3">
        <h2 id="summary-h" className="text-lg font-bold sm:text-xl">
          Budget at a glance
        </h2>
        <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-bold uppercase tracking-wider text-accent">
          Exact INR Split
        </span>
      </div>
      <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-paper/60 p-4 shadow-sm">
          <dt className="text-xs font-semibold uppercase tracking-wider text-ink-soft">
            Total budget
          </dt>
          <dd className="tabular mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
            {formatINR(status.total)}
          </dd>
          <dd className="mt-0.5 text-xs font-semibold text-accent">{toLakh(status.total)}</dd>
        </div>
        <div className="rounded-2xl border border-line bg-paper/60 p-4 shadow-sm">
          <dt className="text-xs font-semibold uppercase tracking-wider text-ink-soft">
            Allocated ({categoryCount} categories)
          </dt>
          <dd className="tabular mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
            {formatINR(allocatedTotal)}
          </dd>
          <dd className="mt-0.5 text-xs font-semibold text-ok">
            Committed: {formatINR(status.committed)}
          </dd>
        </div>
        <div className="rounded-2xl border border-line bg-paper/60 p-4 shadow-sm">
          <dt className="text-xs font-semibold uppercase tracking-wider text-ink-soft">
            Remaining (uncommitted)
          </dt>
          <dd className="tabular mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
            {formatINR(remainingUncommitted)}
          </dd>
          <dd className="mt-0.5 text-xs text-ink-soft">
            Contingency: {formatINR(plan.allocation.contingency)}
          </dd>
        </div>
      </dl>
      <div className="mt-6 pt-2">
        <AllocationBar plan={plan} />
      </div>

      <SectionRegenerateBar
        plan={plan}
        section="budget"
        today={today}
        inputId="regen-budget-note"
        label="Budget adjustment note"
        placeholder="Optional change request (e.g. prioritize photography, trim decor)…"
        buttonLabel="Regenerate budget"
        fallbackError="Could not regenerate budget."
        onReplacePlan={onReplacePlan}
      />
    </section>
  );
}
