import type { OrchestrationState } from '../agents/useOrchestration.js';
import type { AgentId } from '../schemas/index.js';
import { Icon } from './Icon.js';
import { modelLabel, splitThought } from './ThinkingTrace.js';

export function AgentStatusBadge({ agent, state }: { agent: AgentId; state: OrchestrationState }) {
  if (state.activeAgent === agent) {
    return (
      <span className="badge border border-accent/30 bg-accent-soft text-accent">
        <Icon name="sparkle" className="thinking-pulse h-3 w-3" />
        <span>Working</span>
      </span>
    );
  }
  if (agent === 'mastermind' && state.mastermind) {
    return (
      <span className="badge-verified">
        <Icon name="check" className="h-3 w-3" />
        <span>Done</span>
      </span>
    );
  }
  if (agent === 'workhorse' && state.workhorse) {
    return (
      <span className="badge-verified">
        <Icon name="check" className="h-3 w-3" />
        <span>Delivered ({state.attempt})</span>
      </span>
    );
  }
  if (agent === 'devils_advocate') {
    const latest = state.reviews[state.reviews.length - 1];
    if (latest) {
      const passed = latest.review.passedCritical;
      return (
        <span className={passed ? 'badge-verified' : 'badge-warn'}>
          <Icon name={passed ? 'check' : 'alert'} className="h-3 w-3" />
          <span>{passed ? 'Passed' : 'Changes requested'}</span>
        </span>
      );
    }
  }
  return <span className="badge-estimate">Waiting</span>;
}

export function AgentThoughts({ thoughts, model }: { thoughts: string[]; model: string | null }) {
  if (thoughts.length === 0 && !model) return null;
  return (
    <div className="mt-3 space-y-2 border-t border-line/60 pt-2.5 text-xs">
      {model && <p className="font-semibold text-ok">Model: {modelLabel(model)}</p>}
      {thoughts.length > 0 && (
        <ul className="space-y-1.5 text-ink-soft">
          {thoughts.slice(-3).map((t, i) => {
            const { title, body } = splitThought(t);
            return (
              <li key={i} className="rounded-lg bg-paper/70 px-2.5 py-1.5">
                {title && <strong className="text-ink">{title}: </strong>}
                <span>{body}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
