import { BRAND } from '../lib/branding.js';
import type { Plan } from '../schemas/index.js';
import { Icon } from './Icon.js';

const AGENTS = [
  {
    name: 'Mastermind',
    role: 'Chief Planning Strategist',
    description:
      'Breaks down your event type, date, budget, and guest count into structured planning stages, dependencies, constraints, and acceptance criteria.',
  },
  {
    name: 'Workhorse',
    role: 'Execution Specialist',
    description:
      'Completes the delegated work: builds an overlap-free event schedule, an exact INR budget split, and a stage-by-stage preparation checklist.',
  },
  {
    name: 'Devil’s Advocate',
    role: 'Independent Quality Reviewer',
    description:
      'Audits schedule overlaps, budget arithmetic, missing tasks, and deadline feasibility — sending flawed sections back to Workhorse for correction.',
  },
] as const;

export function LandingView({
  hasSavedPlan,
  onStart,
  onResume,
}: {
  hasSavedPlan: boolean;
  onStart: () => void;
  onResume: () => void;
}) {
  return (
    <div className="space-y-8 py-2">
      <section className="card border-line/80 bg-gradient-to-br from-card via-card to-accent-soft/30 p-6 sm:p-10">
        <span className="inline-flex items-center gap-2 rounded-full border border-accent/25 bg-accent-soft px-3 py-1 text-xs font-bold uppercase tracking-wider text-accent">
          <Icon name="sparkle" className="h-3.5 w-3.5" />
          {BRAND.name}
        </span>
        <h2 className="mt-4 max-w-3xl font-display text-3xl font-extrabold tracking-tight text-ink sm:text-5xl">
          Plan every celebration with three collaborating AI agents.
        </h2>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-soft sm:text-base">
          Enter your event type, date, total budget in INR, and guest count.{' '}
          <strong>Mastermind</strong> designs the strategy, <strong>Workhorse</strong> builds your
          schedule, budget split, and checklist, and <strong>Devil’s Advocate</strong> audits every
          deliverable for mistakes and sends back corrections before your final plan appears.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <button
            type="button"
            className="btn-primary min-h-12 px-7 text-sm font-bold shadow-card"
            onClick={onStart}
          >
            <Icon name="sparkle" className="h-4 w-4" />
            Start Planning
          </button>
          {hasSavedPlan && (
            <button
              type="button"
              className="btn-secondary min-h-12 px-6 text-sm font-semibold"
              onClick={onResume}
            >
              Resume Saved Plan
            </button>
          )}
        </div>
      </section>

      <section aria-labelledby="how-agents-h">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="how-agents-h" className="text-lg font-bold text-ink sm:text-xl">
            How the multi-agent workflow collaborates
          </h3>
          <p className="text-xs font-medium text-ink-soft">
            Mastermind → Workhorse → Devil’s Advocate → Bounded Revisions → Verified Plan
          </p>
        </div>
        <ol className="grid gap-4 md:grid-cols-3">
          {AGENTS.map((agent, index) => (
            <li key={agent.name} className="card flex flex-col justify-between p-5 sm:p-6">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-bold text-accent">
                    Agent {index + 1}
                  </span>
                  <span className="text-xs font-semibold text-ink-soft">{agent.role}</span>
                </div>
                <h4 className="mt-3 font-display text-lg font-bold text-ink">{agent.name}</h4>
                <p className="mt-2 text-xs leading-relaxed text-ink-soft sm:text-sm">
                  {agent.description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="card p-5 sm:p-6" aria-labelledby="deliverables-h">
        <h3 id="deliverables-h" className="text-base font-bold text-ink">
          Three connected deliverables in one audited workspace
        </h3>
        <ul className="mt-3 grid gap-3 text-xs text-ink-soft sm:grid-cols-3 sm:text-sm">
          <li className="rounded-xl border border-line bg-paper/60 p-3.5">
            <strong className="block font-bold text-ink">1. Event Schedule</strong>
            Chronological, overlap-checked activities with priorities and dependencies.
          </li>
          <li className="rounded-xl border border-line bg-paper/60 p-3.5">
            <strong className="block font-bold text-ink">2. Exact Budget Split (₹)</strong>
            Adapted categories summing strictly to your INR budget with contingency buffer.
          </li>
          <li className="rounded-xl border border-line bg-paper/60 p-3.5">
            <strong className="block font-bold text-ink">3. Actionable Checklist</strong>
            Stage-organized tasks with realistic deadlines, roles, and completion tracking.
          </li>
        </ul>
      </section>
    </div>
  );
}

export type LandingResumeCheck = Pick<Plan, 'occasion'> | null;
