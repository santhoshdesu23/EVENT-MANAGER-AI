import { useState } from 'react';
import { parseIntake, type RequestOptions } from '../lib/api.js';
import { useAiCall } from '../lib/useAiCall.js';
import type { IntakeParse } from '../schemas/index.js';
import { Icon } from './Icon.js';
import { AnswerMeta } from './ThinkingTrace.js';
import { AiError, AiLoading } from './ui.js';

export const EXAMPLE_EVENT =
  'Wedding in Pune, 200 guests, 8 lakh budget, mid-Feb, simple ceremony with premium catering';

/**
 * Optional free-text AI intake helper. Populates structured setup fields from a description.
 */
export function DescribeEvent({ onParsed }: { onParsed: (result: IntakeParse) => string[] }) {
  const [description, setDescription] = useState('');
  const [filled, setFilled] = useState<string | null>(null);
  const ai = useAiCall((options: RequestOptions, text: string) => parseIntake(text, options));

  async function fill() {
    setFilled(null);
    const result = await ai.run(description);
    if (!result) return;
    const found = onParsed(result);
    setFilled(
      found.length
        ? `Filled ${found.join(', ')}. Review the form below and run the 3 AI agents.`
        : 'Could not extract structured parameters from that text. Fill the four inputs directly.',
    );
  }

  return (
    <section className="card" aria-labelledby="describe-h">
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <Icon name="sparkle" className="h-4 w-4" />
        </div>
        <div>
          <h2 id="describe-h" className="text-base font-bold sm:text-lg">
            Quick pre-fill from description (optional)
          </h2>
          <p className="hint">
            Describe your event in plain English or Hinglish to auto-fill the form.
          </p>
        </div>
      </div>

      <label htmlFor="describe" className="sr-only">
        Event description
      </label>
      <textarea
        id="describe"
        className="input mt-3 min-h-24 text-sm leading-relaxed"
        maxLength={1000}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder={EXAMPLE_EVENT}
      />

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={`min-h-10 ${description.trim() === '' ? 'btn-secondary' : 'btn-primary'}`}
            onClick={() => void fill()}
            disabled={description.trim() === '' || ai.state.status === 'loading'}
          >
            <Icon name="sparkle" className="h-4 w-4" />
            Fill form from description
          </button>
          {description.trim() === '' && (
            <button
              type="button"
              className="btn-quiet min-h-10 text-xs font-semibold"
              onClick={() => setDescription(EXAMPLE_EVENT)}
            >
              Use example
            </button>
          )}
        </div>
        <span className="tabular text-xs text-ink-soft">{description.length}/1000 chars</span>
      </div>

      <div className="mt-3" aria-live="polite">
        {ai.state.status === 'loading' && (
          <AiLoading label="Extracting event details…" progress={ai.progress} />
        )}
        {ai.state.status === 'error' && (
          <AiError message={ai.state.message} onRetry={() => void fill()} />
        )}
        {filled && ai.state.status === 'done' && (
          <div className="rounded-xl border border-accent/20 bg-accent-soft/40 p-3">
            <p className="text-xs font-semibold text-accent">{filled}</p>
            <AnswerMeta progress={ai.progress} />
          </div>
        )}
      </div>
    </section>
  );
}
