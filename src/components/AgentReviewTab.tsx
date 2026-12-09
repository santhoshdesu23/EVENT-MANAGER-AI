import type { Plan } from '../schemas/index.js';
import { Icon } from './Icon.js';

export function AgentReviewTab({ plan }: { plan: Plan }) {
  const summary = plan.agentSummary;
  if (!summary) {
    return (
      <section className="card p-6">
        <h2 className="text-lg font-bold text-ink">Multi-Agent Audit Summary</h2>
        <p className="mt-2 text-sm text-ink-soft">
          This plan was initialized without a multi-agent orchestration record. Re-run the 3 AI
          agents from Event setup to generate Mastermind strategy, Workhorse execution, and Devil’s
          Advocate verification.
        </p>
      </section>
    );
  }

  const passed = summary.reviewStatus !== 'failed_critical';
  return (
    <div className="space-y-6">
      <section className="card p-5 sm:p-6" aria-labelledby="da-verdict-h">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="da-verdict-h" className="text-lg font-bold text-ink sm:text-xl">
              Devil’s Advocate Review Verdict
            </h2>
            <p className="mt-1 text-xs text-ink-soft">
              Completed after {summary.revisionAttempts} correction pass
              {summary.revisionAttempts === 1 ? '' : 'es'}.
            </p>
          </div>
          <span className={passed ? 'badge-verified' : 'badge-warn'}>
            <Icon name={passed ? 'check' : 'alert'} className="h-3.5 w-3.5" />
            <span>
              {summary.reviewStatus === 'approved'
                ? 'Approved'
                : summary.reviewStatus === 'approved_with_warnings'
                  ? 'Approved with warnings'
                  : summary.reviewStatus === 'failed_critical'
                    ? 'Critical issues unresolved'
                    : 'Manual'}
            </span>
          </span>
        </div>
        <p className="mt-3 text-sm font-medium text-ink">{summary.summary}</p>

        {summary.findings.length > 0 && (
          <ul className="mt-4 space-y-2.5">
            {summary.findings.map((f) => (
              <li
                key={f.id}
                className={`rounded-xl border p-3.5 text-xs ${
                  f.severity === 'critical'
                    ? 'border-warn/35 bg-warn-soft text-warn'
                    : 'border-line bg-paper text-ink'
                }`}
              >
                <p className="font-bold uppercase tracking-wider">
                  {f.severity} · {f.deliverable}
                </p>
                <p className="mt-1 font-semibold">{f.issue}</p>
                <p className="mt-0.5 text-ink-soft">{f.whyItMatters}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card p-5 sm:p-6" aria-labelledby="mm-strat-h">
        <h2 id="mm-strat-h" className="text-lg font-bold text-ink sm:text-xl">
          Mastermind Strategy & Validation Criteria
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink">{summary.planningStrategy}</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-line bg-paper/60 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-soft">
              Key Constraints
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-ink">
              {summary.constraints.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-line bg-paper/60 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-soft">
              Acceptance Criteria
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-ink">
              {summary.validationCriteria.map((v) => (
                <li key={v}>{v}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
