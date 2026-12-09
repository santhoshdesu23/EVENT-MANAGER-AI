import { ACTIVE_CATEGORIES, categoryLabel } from '../engine/index.js';
import type { Category, EventType } from '../schemas/index.js';
import { Field } from './ui.js';

/** Optional event customization: city, vibe/style, and priority budget categories. */
export function PlanExtras({
  occasion,
  vibe,
  city,
  priorities,
  onVibe,
  onCity,
  onPriorities,
}: {
  occasion: EventType;
  vibe: string;
  city: string;
  priorities: Category[];
  onVibe: (vibe: string) => void;
  onCity: (city: string) => void;
  onPriorities: (priorities: Category[]) => void;
}) {
  const priorityOptions = ACTIVE_CATEGORIES[occasion].filter((c) => c !== 'contingency');

  function toggle(category: Category) {
    onPriorities(
      priorities.includes(category)
        ? priorities.filter((c) => c !== category)
        : [...priorities, category],
    );
  }

  return (
    <details className="group rounded-2xl border border-line bg-paper/50 p-4 transition-all open:bg-card open:shadow-sm">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between font-semibold text-ink">
        <span>Optional details (style, city & priorities)</span>
        <span className="text-xs font-semibold text-accent transition-transform duration-200 group-open:rotate-180">
          ▼
        </span>
      </summary>
      <div className="mt-4 space-y-4 border-t border-line/60 pt-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="City or location"
            hint="Optional; helps tailor logistics and cultural flow."
          >
            {(p) => (
              <input
                {...p}
                className="input"
                maxLength={80}
                placeholder="e.g. Bengaluru, Pune, Mumbai"
                value={city}
                onChange={(e) => onCity(e.target.value)}
              />
            )}
          </Field>
          <Field label="Style, theme or notes" hint="Optional; e.g. minimalist, outdoor evening.">
            {(p) => (
              <input
                {...p}
                className="input"
                maxLength={200}
                placeholder="e.g. Formal keynote + networking dinner"
                value={vibe}
                onChange={(e) => onVibe(e.target.value)}
              />
            )}
          </Field>
        </div>

        <fieldset>
          <legend className="label">Priority areas (optional)</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {priorityOptions.map((c) => {
              const selected = priorities.includes(c);
              return (
                <label
                  key={c}
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                    selected
                      ? 'border-accent/40 bg-accent-soft text-accent'
                      : 'border-line bg-field text-ink hover:border-ink-soft/30 hover:bg-paper'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded accent-accent"
                    checked={selected}
                    onChange={() => toggle(c)}
                  />
                  <span>{categoryLabel(occasion, c)}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>
    </details>
  );
}
