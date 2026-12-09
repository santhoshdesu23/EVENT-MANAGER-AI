import { useMemo } from 'react';
import {
  affectedByDelays,
  buildSchedule,
  checklistToCsv,
  compressTasks,
  diffDays,
  scheduleCompression,
  ScheduleError,
  STAGE_LABELS,
  timelineToIcs,
  type ScheduledTask,
} from '../engine/index.js';
import { downloadText } from '../lib/download.js';
import { formatDate } from '../lib/format.js';
import { CHECKLIST_STAGES, type ChecklistStage, type Plan } from '../schemas/index.js';
import type { Action } from '../state/planStore.js';
import { Icon } from './Icon.js';
import { SectionRegenerateBar } from './SectionRegenerateBar.js';
import { TaskRow } from './TaskRow.js';

const EMPTY: ScheduledTask[] = [];

export function ChecklistTab({
  plan,
  today,
  dispatch,
}: {
  plan: Plan;
  today: string;
  dispatch: (action: Action) => void;
}) {
  const result = useMemo(() => {
    try {
      return { schedule: buildSchedule(plan.tasks, plan.eventDate, today), error: null };
    } catch (error) {
      return {
        schedule: EMPTY,
        error: error instanceof ScheduleError ? error.message : 'The checklist could not be built.',
      };
    }
  }, [plan.tasks, plan.eventDate, today]);
  const affected = useMemo(() => {
    try {
      return affectedByDelays(compressTasks(plan.tasks, plan.eventDate, today));
    } catch {
      return {};
    }
  }, [plan.tasks, plan.eventDate, today]);
  const compression = useMemo(
    () => scheduleCompression(plan.tasks, plan.eventDate, today),
    [plan.tasks, plan.eventDate, today],
  );
  const titles = useMemo(
    () => Object.fromEntries(plan.tasks.map((t) => [t.id, t.title])),
    [plan.tasks],
  );

  const stageGroups = useMemo(() => {
    const map = new Map<ChecklistStage, ScheduledTask[]>();
    for (const task of result.schedule) {
      const list = map.get(task.stage) ?? [];
      list.push(task);
      map.set(task.stage, list);
    }
    return CHECKLIST_STAGES.map((stage) => ({
      stage,
      label: STAGE_LABELS[stage],
      tasks: map.get(stage) ?? [],
    })).filter((g) => g.tasks.length > 0);
  }, [result.schedule]);

  const daysToEvent = diffDays(today, plan.eventDate);
  const doneCount = plan.tasks.filter((t) => t.status === 'done').length;
  const problems = result.schedule.filter(
    (t) => t.status !== 'done' && (t.flags.atRisk || t.flags.overdue || t.flags.impossible),
  ).length;

  if (result.error) {
    return (
      <div role="alert" className="card text-warn">
        <p className="flex items-center gap-2 font-semibold">
          <Icon name="alert" />
          {result.error}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="card shadow-card" aria-labelledby="tl-h">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="tl-h" className="text-lg font-bold sm:text-xl">
              Actionable task checklist
            </h2>
            <p className="mt-1 text-xs font-semibold text-ink-soft sm:text-sm">
              {doneCount} of {plan.tasks.length} tasks done · Event on{' '}
              <strong className="text-ink">{formatDate(plan.eventDate)}</strong>
              {daysToEvent > 0
                ? ` · ${daysToEvent} days to go`
                : daysToEvent === 0
                  ? ' · today'
                  : ' · this date has passed'}
            </p>
            <p className="hint">Delay a task and dependent deadlines shift automatically.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-secondary min-h-10 px-3.5 text-xs font-semibold shadow-sm"
              onClick={() =>
                downloadText(
                  `checklist-${plan.occasion}-${plan.eventDate}.csv`,
                  checklistToCsv(result.schedule),
                  'text/csv;charset=utf-8',
                )
              }
            >
              <Icon name="file" className="h-4 w-4 text-accent" />
              Export checklist (.csv)
            </button>
            <button
              type="button"
              className="btn-secondary min-h-10 px-3.5 text-xs font-semibold shadow-sm"
              onClick={() =>
                downloadText(
                  `event-manager-${plan.occasion}-${plan.eventDate}.ics`,
                  timelineToIcs(plan, result.schedule, today),
                  'text/calendar;charset=utf-8',
                )
              }
            >
              <Icon name="calendar" className="h-4 w-4 text-accent" />
              Add deadlines to calendar (.ics)
            </button>
          </div>
        </div>

        {compression.compressed && (
          <div
            data-testid="compressed-note"
            className="mt-4 rounded-xl border border-accent/25 bg-accent-soft/40 p-3.5 text-xs font-medium text-ink"
          >
            Your event is {compression.availableDays} days away, sooner than the usual{' '}
            {compression.spanDays}-day runway, so earlier task deadlines were compressed
            proportionally.
          </div>
        )}

        {problems > 0 ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-warn/30 bg-warn-soft p-3 text-xs font-semibold text-warn">
            <Icon name="alert" className="h-4 w-4 shrink-0" />
            <span>
              {problems === 1 ? '1 task needs attention' : `${problems} tasks need attention`}
            </span>
          </div>
        ) : (
          <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-ok">
            <Icon name="check" className="h-4 w-4" />
            <span>On track</span>
          </div>
        )}

        <SectionRegenerateBar
          plan={plan}
          section="checklist"
          today={today}
          inputId="regen-check-note"
          label="Checklist adjustment note"
          placeholder="Optional change request (e.g. add sound permit verification, extra transport tasks)…"
          buttonLabel="Regenerate checklist"
          fallbackError="Could not regenerate checklist."
          onReplacePlan={(updated) => dispatch({ type: 'replace', plan: updated })}
        />
      </section>

      <div className="space-y-6">
        {stageGroups.map((group) => (
          <section key={group.stage} aria-labelledby={`stage-${group.stage}`} className="space-y-3">
            <div className="flex items-center gap-2 px-1">
              <span className="h-2 w-2 rounded-full bg-accent" />
              <h3
                id={`stage-${group.stage}`}
                className="text-sm font-bold uppercase tracking-wider text-ink-soft"
              >
                {group.label}
              </h3>
            </div>
            <ul className="space-y-3">
              {group.tasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  occasion={plan.occasion}
                  titles={titles}
                  pushedBy={affected[task.id] ?? null}
                  onStatus={(id, status) => dispatch({ type: 'setTaskStatus', id, status })}
                  onDelay={(id, days) => dispatch({ type: 'setDelay', id, days })}
                  onAssignee={(id, assignee) => dispatch({ type: 'setAssignee', id, assignee })}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
