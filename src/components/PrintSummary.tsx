import { memo } from 'react';
import {
  activeCategoriesOf,
  budgetStatus,
  buildSchedule,
  categoryLabel,
  categoryNeeds,
  defaultReasonFor,
  effectiveCost,
  eventTypeLabel,
  formatINR,
  percentOf,
  planReadiness,
  STAGE_LABELS,
} from '../engine/index.js';
import { BRAND } from '../lib/branding.js';
import { formatDate } from '../lib/format.js';
import type { Plan } from '../schemas/index.js';

/** Printable executive summary formatted via @media print CSS. */
export const PrintSummary = memo(function PrintSummary({
  plan,
  today,
}: {
  plan: Plan;
  today: string;
}) {
  const status = budgetStatus(plan);
  const needs = categoryNeeds(plan);
  const readiness = planReadiness(plan);
  const active = activeCategoriesOf(plan);
  const reasonMap = new Map(plan.allocationNotes.map((n) => [n.category, n.reason]));
  let schedule: ReturnType<typeof buildSchedule> = [];
  try {
    schedule = buildSchedule(plan.tasks, plan.eventDate, today);
  } catch {
    schedule = [];
  }
  const accepted = plan.quotes.filter((q) => q.accepted);
  const title = eventTypeLabel(plan.occasion, plan.customEventName);

  return (
    <article
      className="print-only print-sheet p-8 font-sans"
      aria-label="Plan summary for printing"
    >
      <div className="border-b-2 border-ink pb-4">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-widest text-ink">
            {BRAND.name} · {BRAND.tagline}
          </p>
          <span className="text-xs text-ink-soft">Generated: {formatDate(today)}</span>
        </div>
        <h1 className="mt-2 font-display text-3xl font-extrabold text-ink">{title}</h1>
        <p className="mt-1 text-sm text-ink-soft">
          {formatDate(plan.eventDate)} · {plan.guests} guests · Total budget{' '}
          {formatINR(plan.totalBudget)}
          {plan.city ? ` · ${plan.city}` : ''}
          {plan.vibe ? ` · ${plan.vibe}` : ''}
        </p>
        <p className="mt-1 text-xs font-semibold text-ink">
          Readiness {readiness.percent}% · {readiness.tasksDone}/{readiness.tasksTotal} tasks done ·{' '}
          {readiness.quotesVerified}/{readiness.quotesTotal} vendors verified
        </p>
      </div>

      {plan.schedule.length > 0 && (
        <>
          <h2 className="mt-6 text-base font-bold uppercase tracking-wider text-ink">
            Event Schedule
          </h2>
          <table className="mt-2 w-full text-xs">
            <thead>
              <tr className="border-b border-ink">
                <th scope="col" className="py-2 text-left">
                  Time
                </th>
                <th scope="col" className="py-2 text-left">
                  Activity
                </th>
                <th scope="col" className="py-2 text-left">
                  Priority
                </th>
                <th scope="col" className="py-2 text-left">
                  Details
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-300">
              {plan.schedule.map((s) => (
                <tr key={s.id}>
                  <td className="py-2 font-semibold">
                    {s.startTime}–{s.endTime}
                  </td>
                  <th scope="row" className="py-2 text-left font-semibold">
                    {s.activity}
                  </th>
                  <td className="py-2 uppercase">{s.priority}</td>
                  <td className="py-2">{s.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h2 className="mt-6 text-base font-bold uppercase tracking-wider text-ink">
        Budget Distribution
      </h2>
      <table className="mt-2 w-full text-xs">
        <thead>
          <tr className="border-b border-ink">
            <th scope="col" className="py-2 text-left">
              Category
            </th>
            <th scope="col" className="py-2 text-left">
              Allocated
            </th>
            <th scope="col" className="py-2 text-left">
              Share
            </th>
            <th scope="col" className="py-2 text-left">
              Basis
            </th>
            <th scope="col" className="py-2 text-left">
              Reason
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-300">
          {active.map((c) => (
            <tr key={c}>
              <th scope="row" className="py-2 text-left font-semibold">
                {categoryLabel(plan.occasion, c)}
              </th>
              <td className="py-2">{formatINR(plan.allocation[c])}</td>
              <td className="py-2">{percentOf(plan.allocation[c], plan.totalBudget)}%</td>
              <td className="py-2">
                {needs.find((n) => n.category === c)?.verified ? 'Verified quotation' : 'Estimate'}
              </td>
              <td className="py-2">{reasonMap.get(c) ?? defaultReasonFor(plan.occasion, c)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs font-medium text-ink-soft">
        Committed {formatINR(status.committed)} · Estimated {formatINR(status.estimated)}
        {status.overBy > 0 ? ` · Over budget by ${formatINR(status.overBy)}` : ' · Within budget'}
      </p>

      {accepted.length > 0 && (
        <>
          <h2 className="mt-6 text-base font-bold uppercase tracking-wider text-ink">
            Accepted Vendor Quotations
          </h2>
          <ul className="mt-2 list-disc pl-5 text-xs">
            {accepted.map((q) => {
              const cost = effectiveCost(q.quote, plan.guests);
              return (
                <li key={q.id} className="py-0.5">
                  <strong>
                    {categoryLabel(plan.occasion, q.category)}: {q.quote.vendorName ?? 'Vendor'}
                  </strong>{' '}
                  · {cost === null ? 'Price not stated' : formatINR(cost)}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <h2 className="mt-6 text-base font-bold uppercase tracking-wider text-ink">
        Actionable Checklist
      </h2>
      <table className="mt-2 w-full text-xs">
        <thead>
          <tr className="border-b border-ink">
            <th scope="col" className="py-2 text-left">
              Stage
            </th>
            <th scope="col" className="py-2 text-left">
              Task
            </th>
            <th scope="col" className="py-2 text-left">
              Deadline
            </th>
            <th scope="col" className="py-2 text-left">
              Owner
            </th>
            <th scope="col" className="py-2 text-left">
              Status
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-300">
          {schedule.map((t) => (
            <tr key={t.id}>
              <td className="py-2">{STAGE_LABELS[t.stage]}</td>
              <th scope="row" className="py-2 text-left font-semibold">
                {t.title}
              </th>
              <td className="py-2">{formatDate(t.effectiveDate)}</td>
              <td className="py-2">{t.assignee ?? t.responsibleRole ?? '-'}</td>
              <td className="py-2 text-[10px] font-semibold uppercase">{t.status}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <footer className="mt-8 border-t border-gray-400 pt-3 text-center text-[10px] text-ink-soft">
        Amounts are estimates unless marked as a verified quotation. Planned with {BRAND.name}.
      </footer>
    </article>
  );
});
