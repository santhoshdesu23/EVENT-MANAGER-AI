import { useState } from 'react';
import { regeneratePlanSection } from '../agents/regenerate.js';
import { ApiError } from '../lib/api.js';
import type { DeliverableKey, Plan } from '../schemas/index.js';
import { Icon } from './Icon.js';
import { AiError } from './ui.js';

/** Reusable feedback + AI section regeneration control for Schedule, Budget, and Checklist tabs. */
export function SectionRegenerateBar({
  plan,
  section,
  today,
  inputId,
  label,
  placeholder,
  buttonLabel,
  fallbackError,
  onReplacePlan,
}: {
  plan: Plan;
  section: DeliverableKey;
  today: string;
  inputId: string;
  label: string;
  placeholder: string;
  buttonLabel: string;
  fallbackError: string;
  onReplacePlan: (next: Plan) => void;
}) {
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const updated = await regeneratePlanSection(plan, section, today, feedback);
      onReplacePlan(updated);
      setFeedback('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : fallbackError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line/60 pt-4">
        <label htmlFor={inputId} className="sr-only">
          {label}
        </label>
        <input
          id={inputId}
          className="input min-h-10 flex-1 text-xs"
          placeholder={placeholder}
          value={feedback}
          disabled={busy}
          onChange={(e) => setFeedback(e.target.value)}
        />
        <button
          type="button"
          className="btn-secondary min-h-10 px-4 text-xs font-semibold"
          disabled={busy}
          onClick={() => void run()}
        >
          <Icon name="sparkle" className="h-4 w-4 text-accent" />
          {busy ? 'Regenerating…' : buttonLabel}
        </button>
      </div>
      {error && (
        <div className="mt-3">
          <AiError message={error} onRetry={() => void run()} />
        </div>
      )}
    </>
  );
}
