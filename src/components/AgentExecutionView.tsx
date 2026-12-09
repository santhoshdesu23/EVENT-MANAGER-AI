import type { OrchestrationState } from '../agents/useOrchestration.js';
import { AgentStatusBadge, AgentThoughts } from './AgentCardParts.js';
import { AiError } from './ui.js';

/**
 * Real-time Multi-Agent Collaboration Screen.
 * Every status, thought, deliverable, and revision badge comes directly from backend NDJSON events.
 */
export function AgentExecutionView({
  state,
  onCancel,
  onRetry,
  onBackToSetup,
  onOpenDashboard,
}: {
  state: OrchestrationState;
  onCancel: () => void;
  onRetry: () => void;
  onBackToSetup: () => void;
  onOpenDashboard: () => void;
}) {
  const latestReview = state.result?.review ?? state.reviews[state.reviews.length - 1]?.review;
  const criticalFailed = state.status === 'done' && latestReview && !latestReview.passedCritical;

  return (
    <div className="space-y-6" aria-live="polite">
      <section className="card p-5 sm:p-6" aria-labelledby="orch-status-h">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-bold uppercase tracking-wider text-accent">
              Live Multi-Agent Pipeline · Pass {state.attempt}
            </span>
            <h2 id="orch-status-h" className="mt-2.5 text-xl font-bold text-ink sm:text-2xl">
              {state.stage || 'Multi-Agent Execution'}
            </h2>
            <p className="mt-1 text-xs text-ink-soft sm:text-sm">{state.message}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {state.status === 'running' && (
              <button type="button" className="btn-secondary min-h-10 text-xs" onClick={onCancel}>
                Cancel run
              </button>
            )}
            {state.status === 'done' && (
              <button
                type="button"
                className="btn-primary min-h-10 text-xs"
                onClick={onOpenDashboard}
              >
                {criticalFailed ? 'Inspect Draft with Warnings' : 'Open Planning Dashboard'}
              </button>
            )}
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-ink-soft">
            <span>Overall progress</span>
            <span className="tabular">{state.progressPct}%</span>
          </div>
          <progress
            aria-label="Multi-agent planning progress"
            className="h-2 w-full overflow-hidden rounded-full accent-accent"
            max={100}
            value={state.progressPct}
          />
        </div>

        {state.status === 'error' && state.error && (
          <div className="mt-4 space-y-3">
            <AiError message={state.error} onRetry={onRetry} />
            <button type="button" className="btn-quiet text-xs" onClick={onBackToSetup}>
              Back to Event Setup
            </button>
          </div>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <article className="card p-5" aria-label="Mastermind agent">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-ink">Mastermind</h3>
              <p className="text-xs text-ink-soft">Planning Strategist</p>
            </div>
            <AgentStatusBadge agent="mastermind" state={state} />
          </div>
          {state.mastermind ? (
            <div className="mt-3 space-y-2 text-xs text-ink-soft">
              <p className="font-medium text-ink">{state.mastermind.planningStrategy}</p>
              <p>
                Assigned <strong>{state.mastermind.taskDecomposition.length}</strong> tasks across{' '}
                <strong>
                  {state.mastermind.expectedBudgetStructure.recommendedCategories.length}
                </strong>{' '}
                categories.
              </p>
            </div>
          ) : (
            <p className="mt-3 text-xs text-ink-soft">
              Waiting to analyze event constraints and decompose tasks.
            </p>
          )}
          <AgentThoughts thoughts={state.thoughts.mastermind} model={state.models.mastermind} />
        </article>

        <article className="card p-5" aria-label="Workhorse agent">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-ink">Workhorse</h3>
              <p className="text-xs text-ink-soft">Execution Specialist</p>
            </div>
            <AgentStatusBadge agent="workhorse" state={state} />
          </div>
          {state.workhorse ? (
            <ul className="mt-3 space-y-1.5 text-xs text-ink-soft">
              <li>
                Schedule: <strong className="text-ink">{state.workhorse.schedule.length}</strong>{' '}
                time blocks
              </li>
              <li>
                Budget: <strong className="text-ink">{state.workhorse.allocations.length}</strong>{' '}
                adapted categories
              </li>
              <li>
                Checklist: <strong className="text-ink">{state.workhorse.tasks.length}</strong>{' '}
                actionable tasks
              </li>
            </ul>
          ) : (
            <p className="mt-3 text-xs text-ink-soft">
              Waiting for Mastermind’s blueprint before building deliverables.
            </p>
          )}
          <AgentThoughts thoughts={state.thoughts.workhorse} model={state.models.workhorse} />
        </article>

        <article className="card p-5" aria-label="Devil's Advocate agent">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-ink">Devil’s Advocate</h3>
              <p className="text-xs text-ink-soft">Independent Quality Reviewer</p>
            </div>
            <AgentStatusBadge agent="devils_advocate" state={state} />
          </div>
          {latestReview ? (
            <div className="mt-3 space-y-2 text-xs">
              <p className="font-medium text-ink">{latestReview.summary}</p>
              {latestReview.findings.length > 0 && (
                <ul className="space-y-1.5">
                  {latestReview.findings.slice(0, 4).map((f) => (
                    <li
                      key={f.id}
                      className={`rounded-lg border px-2.5 py-1.5 ${
                        f.severity === 'critical'
                          ? 'border-warn/30 bg-warn-soft text-warn'
                          : 'border-line bg-paper text-ink-soft'
                      }`}
                    >
                      <strong className="uppercase">{f.deliverable}: </strong>
                      {f.issue}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p className="mt-3 text-xs text-ink-soft">
              Waiting to audit schedule overlaps, budget arithmetic, and checklist feasibility.
            </p>
          )}
          <AgentThoughts
            thoughts={state.thoughts.devils_advocate}
            model={state.models.devils_advocate}
          />
        </article>
      </div>

      {state.completedSteps.length > 0 && (
        <section className="card p-5" aria-labelledby="orch-log-h">
          <h3 id="orch-log-h" className="text-xs font-bold uppercase tracking-wider text-ink-soft">
            Collaboration log ({state.reviews.length} review pass
            {state.reviews.length === 1 ? '' : 'es'})
          </h3>
          <ol className="mt-2.5 list-decimal space-y-1 pl-5 text-xs font-medium text-ink">
            {state.completedSteps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
