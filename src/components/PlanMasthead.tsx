import { diffDays, eventTypeLabel, toLakh } from '../engine/index.js';
import { formatDate } from '../lib/format.js';
import type { Plan } from '../schemas/index.js';
import { Icon } from './Icon.js';

function countdown(days: number): string {
  if (days > 1) return `${days} days to go`;
  if (days === 1) return 'Tomorrow';
  if (days === 0) return 'Today';
  return 'This date has passed';
}

/** Command center header above dashboard tabs showing event summary and Devil's Advocate verdict. */
export function PlanMasthead({
  plan,
  today,
  onOpenReview,
}: {
  plan: Plan;
  today: string;
  onOpenReview?: () => void;
}) {
  const days = diffDays(today, plan.eventDate);
  const isUrgent = days >= 0 && days <= 14;
  const label = eventTypeLabel(plan.occasion, plan.customEventName);
  const review = plan.agentSummary;

  return (
    <section
      aria-label="Plan summary"
      className="card mb-6 border-line/80 bg-gradient-to-br from-card via-card to-accent-soft/25 p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/20 bg-accent-soft px-3 py-1 text-xs font-bold uppercase tracking-wider text-accent">
            <Icon name="sparkle" className="h-3.5 w-3.5 text-accent" />
            {label}
          </span>
          {review && (
            <span
              className={
                review.reviewStatus === 'failed_critical'
                  ? 'badge-warn'
                  : review.reviewStatus === 'approved_with_warnings'
                    ? 'badge-estimate'
                    : 'badge-verified'
              }
            >
              <Icon
                name={review.reviewStatus === 'failed_critical' ? 'alert' : 'check'}
                className="h-3 w-3"
              />
              <span>
                {review.reviewStatus === 'approved'
                  ? 'Devil’s Advocate approved'
                  : review.reviewStatus === 'approved_with_warnings'
                    ? `Approved with ${review.findings.length} warning(s)`
                    : review.reviewStatus === 'failed_critical'
                      ? 'Failed critical review'
                      : 'Manual baseline'}
              </span>
            </span>
          )}
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            isUrgent
              ? 'border border-warn/30 bg-warn-soft text-warn'
              : 'border border-line bg-paper text-ink-soft'
          }`}
        >
          <Icon name="clock" className="h-3.5 w-3.5" />
          {countdown(days)}
        </span>
      </div>

      <div className="mt-3">
        <h2
          id="plan-title"
          tabIndex={-1}
          className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl"
        >
          {label}
          <span className="block font-normal text-ink-soft sm:inline">
            <span className="hidden sm:inline"> · </span>
            {formatDate(plan.eventDate)}
          </span>
        </h2>
        {(plan.vibe || plan.city) && (
          <p className="mt-1.5 inline-flex flex-wrap items-center gap-2 rounded-lg bg-paper px-2.5 py-1 text-sm font-medium text-ink-soft">
            {plan.city && <span>{plan.city}</span>}
            {plan.city && plan.vibe && <span>·</span>}
            {plan.vibe && <span>&ldquo;{plan.vibe}&rdquo;</span>}
          </p>
        )}
      </div>

      <ul className="mt-4 flex flex-wrap gap-2 text-xs font-semibold sm:gap-3 sm:text-sm">
        <li className="flex items-center gap-2 rounded-xl border border-line bg-paper/80 px-3 py-2 text-ink">
          <Icon name="users" className="h-4 w-4 text-accent" />
          <span>{plan.guests} guests</span>
        </li>
        <li className="flex items-center gap-2 rounded-xl border border-line bg-paper/80 px-3 py-2 text-ink">
          <Icon name="wallet" className="h-4 w-4 text-accent" />
          <span>{toLakh(plan.totalBudget)} budget</span>
        </li>
        <li className="flex items-center gap-2 rounded-xl border border-line bg-paper/80 px-3 py-2 text-ink">
          <Icon name="calendar" className="h-4 w-4 text-accent" />
          <span>{formatDate(plan.eventDate)}</span>
        </li>
        {review && onOpenReview && (
          <li>
            <button
              type="button"
              className="btn-secondary min-h-9 px-3 text-xs font-semibold"
              onClick={onOpenReview}
            >
              Agent review ({review.revisionAttempts} revision
              {review.revisionAttempts === 1 ? '' : 's'})
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
