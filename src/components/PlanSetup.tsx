import { useState, type FormEvent } from 'react';
import { formatINR, isValidISO, parseGuests, parseINR, toLakh } from '../engine/index.js';
import {
  MAX_BUDGET,
  MAX_GUESTS,
  OrchestratePlanRequestSchema,
  type Category,
  type EventType,
  type IntakeParse,
  type OrchestratePlanRequest,
  type Plan,
} from '../schemas/index.js';
import { DescribeEvent } from './DescribeEvent.js';
import { ErrorSummary } from './ErrorSummary.js';
import { Icon } from './Icon.js';
import { PlanExtras } from './PlanExtras.js';
import { budgetValidationError, PlanSetupFields, type SetupErrors } from './PlanSetupFields.js';

export function PlanSetup({
  today,
  existing,
  initialRequest,
  onRunAgents,
}: {
  today: string;
  existing: Plan | null;
  initialRequest?: OrchestratePlanRequest | null;
  onRunAgents: (request: OrchestratePlanRequest) => void;
}) {
  const [occasion, setOccasion] = useState<EventType>(
    existing?.occasion ?? initialRequest?.eventType ?? 'wedding',
  );
  const [customEventName, setCustomEventName] = useState(
    existing?.customEventName ?? initialRequest?.customEventName ?? '',
  );
  const [budgetText, setBudgetText] = useState(
    existing
      ? String(existing.totalBudget)
      : initialRequest
        ? String(initialRequest.totalBudget)
        : '',
  );
  const [guestsText, setGuestsText] = useState(
    existing ? String(existing.guests) : initialRequest ? String(initialRequest.guests) : '',
  );
  const [date, setDate] = useState(existing?.eventDate ?? initialRequest?.eventDate ?? '');
  const [vibe, setVibe] = useState(existing?.vibe ?? initialRequest?.vibe ?? '');
  const [city, setCity] = useState(existing?.city ?? initialRequest?.city ?? '');
  const [priorities, setPriorities] = useState<Category[]>(
    existing?.priorities ?? initialRequest?.priorities ?? [],
  );
  const [errors, setErrors] = useState<SetupErrors>({});
  const [budgetBlurred, setBudgetBlurred] = useState(false);
  const [failedSubmits, setFailedSubmits] = useState(0);

  const budget = parseINR(budgetText);
  const budgetHint =
    budget !== null
      ? `Reads as ${formatINR(budget)} (${toLakh(budget)})`
      : 'Type in INR: 8 lakh, 8L, 8,00,000 or 2 crore.';
  const budgetError =
    errors.budget ??
    (budgetBlurred && budgetText.trim() !== '' && budget === null
      ? "Couldn't read that amount. Try 8 lakh or 8,00,000."
      : undefined);

  function applyParsed(result: IntakeParse): string[] {
    const found: string[] = [];
    if (result.occasion) {
      setOccasion(result.occasion);
      found.push('event type');
    }
    if (result.totalBudget) {
      setBudgetText(String(result.totalBudget));
      found.push('budget');
    }
    if (result.guests) {
      setGuestsText(String(result.guests));
      found.push('guests');
    }
    if (result.eventDate) {
      setDate(result.eventDate);
      found.push('date');
    }
    if (result.vibe) {
      setVibe(result.vibe);
      found.push('style');
    }
    if (result.city) {
      setCity(result.city);
      found.push('city');
    }
    if (result.nonNegotiables.length) {
      setPriorities(result.nonNegotiables);
      found.push('priorities');
    }
    return found;
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const next: SetupErrors = {};
    const guests = parseGuests(guestsText);
    const badBudget = budgetValidationError(budget, MAX_BUDGET);
    if (badBudget) next.budget = badBudget;
    if (guests === null) {
      next.guests = `Enter a guest count between 1 and ${MAX_GUESTS.toLocaleString('en-IN')}.`;
    }
    if (!isValidISO(date)) next.date = 'Select the event date.';
    else if (date < today) next.date = 'Select today or a future event date.';
    setErrors(next);
    if (Object.keys(next).length > 0) {
      setBudgetBlurred(true);
      setFailedSubmits((n) => n + 1);
      return;
    }

    const customTrim = customEventName.trim();
    const cityTrim = city.trim();
    const parsed = OrchestratePlanRequestSchema.safeParse({
      eventType: occasion,
      customEventName: occasion === 'custom' && customTrim ? customTrim : undefined,
      city: cityTrim ? cityTrim : undefined,
      eventDate: date,
      totalBudget: budget,
      guests,
      vibe: vibe.trim(),
      priorities: priorities.filter(
        (c): c is Exclude<Category, 'contingency'> => c !== 'contingency',
      ),
      today,
    });
    if (!parsed.success) {
      setErrors({ budget: 'Please verify your budget, date, and guest count.' });
      setFailedSubmits((n) => n + 1);
      return;
    }
    onRunAgents(parsed.data);
  }

  return (
    <div className="space-y-6">
      <form className="card space-y-5" onSubmit={submit} noValidate aria-labelledby="setup-h">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="setup-h" className="text-xl font-bold sm:text-2xl">
              Event setup
            </h2>
            <p className="hint">
              Enter four details and launch Mastermind, Workhorse, and Devil’s Advocate.
            </p>
          </div>
          <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-bold text-accent">
            4 Required Fields
          </span>
        </div>

        <ErrorSummary
          attempt={failedSubmits}
          errors={[
            ...(budgetError ? [{ fieldId: 'intake-budget', message: budgetError }] : []),
            ...(errors.guests ? [{ fieldId: 'intake-guests', message: errors.guests }] : []),
            ...(errors.date ? [{ fieldId: 'intake-date', message: errors.date }] : []),
          ]}
        />

        <PlanSetupFields
          today={today}
          occasion={occasion}
          customEventName={customEventName}
          date={date}
          budgetText={budgetText}
          guestsText={guestsText}
          budgetHint={budgetHint}
          budgetError={budgetError}
          errors={errors}
          onOccasion={(o) => {
            setOccasion(o);
            setPriorities([]);
          }}
          onCustomName={setCustomEventName}
          onDate={(d) => {
            setDate(d);
            if (errors.date) setErrors((prev) => ({ ...prev, date: undefined }));
          }}
          onBudget={(val) => {
            setBudgetText(val);
            if (errors.budget) setErrors((prev) => ({ ...prev, budget: undefined }));
          }}
          onBudgetBlur={() => setBudgetBlurred(true)}
          onGuests={(val) => {
            setGuestsText(val);
            if (errors.guests) setErrors((prev) => ({ ...prev, guests: undefined }));
          }}
        />

        <PlanExtras
          occasion={occasion}
          vibe={vibe}
          city={city}
          priorities={priorities}
          onVibe={setVibe}
          onCity={setCity}
          onPriorities={setPriorities}
        />

        {existing && (
          <p className="hint">
            Re-running the agents generates a fresh schedule, budget split, and checklist.
          </p>
        )}

        <button type="submit" className="btn-primary min-h-11 w-full px-7 shadow-card sm:w-auto">
          <Icon name="sparkle" className="h-4 w-4" />
          {existing ? 'Re-run 3 AI Agents' : 'Generate Plan with 3 AI Agents'}
        </button>
      </form>

      <DescribeEvent onParsed={applyParsed} />
    </div>
  );
}
