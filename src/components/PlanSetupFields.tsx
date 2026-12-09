import { OCCASION_LABELS, formatINR } from '../engine/index.js';
import { EVENT_TYPES, EventTypeSchema, MAX_GUESTS, type EventType } from '../schemas/index.js';
import { Field } from './ui.js';

export interface SetupErrors {
  budget?: string;
  guests?: string;
  date?: string;
}

export function PlanSetupFields({
  today,
  occasion,
  customEventName,
  date,
  budgetText,
  guestsText,
  budgetHint,
  budgetError,
  errors,
  onOccasion,
  onCustomName,
  onDate,
  onBudget,
  onBudgetBlur,
  onGuests,
}: {
  today: string;
  occasion: EventType;
  customEventName: string;
  date: string;
  budgetText: string;
  guestsText: string;
  budgetHint: string;
  budgetError?: string;
  errors: SetupErrors;
  onOccasion: (value: EventType) => void;
  onCustomName: (value: string) => void;
  onDate: (value: string) => void;
  onBudget: (value: string) => void;
  onBudgetBlur: () => void;
  onGuests: (value: string) => void;
}) {
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="intake-type" label="Event type">
          {(p) => (
            <select
              {...p}
              className="input font-medium"
              value={occasion}
              onChange={(e) => {
                const picked = EventTypeSchema.safeParse(e.target.value);
                if (picked.success) onOccasion(picked.data);
              }}
            >
              {EVENT_TYPES.map((o) => (
                <option key={o} value={o}>
                  {OCCASION_LABELS[o]}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Field id="intake-date" label="Event date" error={errors.date}>
          {(p) => (
            <input
              {...p}
              className="input font-medium"
              type="date"
              min={today}
              value={date}
              onChange={(e) => onDate(e.target.value)}
            />
          )}
        </Field>

        <Field id="intake-budget" label="Total budget (₹)" hint={budgetHint} error={budgetError}>
          {(p) => (
            <input
              {...p}
              className="input font-medium"
              inputMode="text"
              autoComplete="off"
              placeholder="e.g. 8 lakh or 8,00,000"
              value={budgetText}
              onChange={(e) => onBudget(e.target.value)}
              onBlur={onBudgetBlur}
            />
          )}
        </Field>

        <Field
          id="intake-guests"
          label="Number of guests"
          hint={`1 to ${MAX_GUESTS.toLocaleString('en-IN')} guests`}
          error={errors.guests}
        >
          {(p) => (
            <input
              {...p}
              className="input font-medium"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_GUESTS}
              placeholder="e.g. 200"
              value={guestsText}
              onChange={(e) => onGuests(e.target.value)}
            />
          )}
        </Field>
      </div>

      {occasion === 'custom' && (
        <Field id="intake-custom-name" label="Custom event name (optional)">
          {(p) => (
            <input
              {...p}
              className="input font-medium"
              maxLength={80}
              placeholder="e.g. Product Launch Gala, Housewarming"
              value={customEventName}
              onChange={(e) => onCustomName(e.target.value)}
            />
          )}
        </Field>
      )}
    </>
  );
}

export function budgetValidationError(
  budget: number | null,
  maxBudget: number,
): string | undefined {
  return budget === null || budget < 1
    ? `Enter a valid budget between ₹1 and ${formatINR(maxBudget)}.`
    : undefined;
}
