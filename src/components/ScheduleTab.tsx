import { useMemo } from 'react';
import {
  auditSchedule,
  buildSchedule,
  scheduleToMarkdown,
  timelineToIcs,
} from '../engine/index.js';
import { downloadText } from '../lib/download.js';
import { formatDate } from '../lib/format.js';
import type { Plan, Priority } from '../schemas/index.js';
import { Icon } from './Icon.js';
import { SectionRegenerateBar } from './SectionRegenerateBar.js';

const PRIORITY_STYLE: Record<Priority, string> = {
  high: 'badge-warn',
  medium: 'badge-estimate',
  low: 'badge border border-line bg-paper text-ink-soft',
};

export function ScheduleTab({
  plan,
  today,
  onReplacePlan,
}: {
  plan: Plan;
  today: string;
  onReplacePlan: (next: Plan) => void;
}) {
  const scheduleIssues = useMemo(() => auditSchedule(plan.schedule), [plan.schedule]);
  const taskSchedule = useMemo(() => {
    try {
      return buildSchedule(plan.tasks, plan.eventDate, today);
    } catch {
      return [];
    }
  }, [plan.tasks, plan.eventDate, today]);
  const titleMap = useMemo(
    () => Object.fromEntries(plan.schedule.map((s) => [s.id, s.activity])),
    [plan.schedule],
  );

  return (
    <div className="space-y-6">
      <section className="card shadow-card" aria-labelledby="sched-h">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="sched-h" className="text-lg font-bold sm:text-xl">
              Event schedule
            </h2>
            <p className="mt-1 text-xs font-semibold text-ink-soft sm:text-sm">
              {formatDate(plan.eventDate)} · {plan.schedule.length} chronological blocks for{' '}
              {plan.guests} guests
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-secondary min-h-10 px-3.5 text-xs font-semibold"
              onClick={() =>
                downloadText(
                  `event-schedule-${plan.eventDate}.md`,
                  scheduleToMarkdown(plan),
                  'text/markdown;charset=utf-8',
                )
              }
            >
              <Icon name="file" className="h-4 w-4 text-accent" />
              Export schedule (.md)
            </button>
            <button
              type="button"
              className="btn-secondary min-h-10 px-3.5 text-xs font-semibold"
              onClick={() =>
                downloadText(
                  `event-manager-${plan.occasion}-${plan.eventDate}.ics`,
                  timelineToIcs(plan, taskSchedule, today),
                  'text/calendar;charset=utf-8',
                )
              }
            >
              <Icon name="calendar" className="h-4 w-4 text-accent" />
              Export calendar (.ics)
            </button>
          </div>
        </div>

        <div className="mt-4">
          {scheduleIssues.length === 0 ? (
            <p className="flex items-center gap-2 text-xs font-semibold text-ok">
              <Icon name="check" className="h-4 w-4" />
              <span>Overlap-free, valid HH:MM intervals, and dependency order verified.</span>
            </p>
          ) : (
            <div className="rounded-xl border border-warn/30 bg-warn-soft p-3 text-xs font-semibold text-warn">
              <p className="flex items-center gap-1.5">
                <Icon name="alert" className="h-4 w-4 shrink-0" />
                <span>{scheduleIssues[0]?.issue}</span>
              </p>
            </div>
          )}
        </div>

        <SectionRegenerateBar
          plan={plan}
          section="schedule"
          today={today}
          inputId="regen-sched-note"
          label="Schedule adjustment note"
          placeholder="Optional change request (e.g. start at 10:00, add networking tea)…"
          buttonLabel="Regenerate schedule"
          fallbackError="Could not regenerate schedule."
          onReplacePlan={onReplacePlan}
        />
      </section>

      <ol className="space-y-3" aria-label="Event day schedule">
        {plan.schedule.map((item) => (
          <li key={item.id} className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3.5">
                <time className="tabular shrink-0 rounded-xl border border-accent/20 bg-accent-soft px-3 py-1.5 text-xs font-bold text-accent">
                  {item.startTime} – {item.endTime}
                </time>
                <div>
                  <h3 className="text-base font-bold text-ink">{item.activity}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-ink-soft sm:text-sm">
                    {item.description}
                  </p>
                </div>
              </div>
              <span className={PRIORITY_STYLE[item.priority]}>
                {item.priority.toUpperCase()} priority
              </span>
            </div>
            {item.dependencies.length > 0 && (
              <p className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line/60 pt-2.5 text-xs">
                <span className="font-semibold text-ink-soft">Depends on:</span>
                {item.dependencies.map((depId) => (
                  <span
                    key={depId}
                    className="rounded-md border border-line bg-paper px-2 py-0.5 font-semibold text-ink"
                  >
                    {titleMap[depId] ?? depId}
                  </span>
                ))}
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
