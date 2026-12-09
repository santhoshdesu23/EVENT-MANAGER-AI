import { useCallback, useMemo, useRef } from 'react';
import {
  budgetStatus,
  categoryNeeds,
  defaultReasonFor,
  eventTypeLabel,
  formatINR,
  generateOverBudgetOptions,
  parseGuests,
  parseINR,
  scaleGuests,
} from '../engine/index.js';
import { useSyncedText } from '../lib/useSyncedText.js';
import { MAX_GUESTS, type Category, type Plan } from '../schemas/index.js';
import type { Action } from '../state/planStore.js';
import { SWATCH_CLASS } from './AllocationBar.js';
import { BudgetSummaryCard } from './BudgetSummaryCard.js';
import { CategoryRow } from './CategoryRow.js';
import { Icon } from './Icon.js';
import { TradeoffPanel } from './TradeoffPanel.js';
import { Field } from './ui.js';

export function BudgetTab({
  plan,
  today,
  dispatch,
}: {
  plan: Plan;
  today: string;
  dispatch: (action: Action) => void;
}) {
  const status = useMemo(() => budgetStatus(plan), [plan]);
  const needs = useMemo(() => categoryNeeds(plan), [plan]);
  const options = useMemo(() => generateOverBudgetOptions(plan), [plan]);
  const impact = useMemo(() => scaleGuests(plan, plan.guests), [plan]);
  const reasonMap = useMemo(
    () => new Map(plan.allocationNotes.map((n) => [n.category, n.reason])),
    [plan.allocationNotes],
  );

  const [guestsText, setGuestsText] = useSyncedText(String(plan.guests));
  const [budgetText, setBudgetText] = useSyncedText(String(plan.totalBudget));
  const [perPlateText, setPerPlateText] = useSyncedText(String(Math.round(plan.perPlate)));

  const onChange = useCallback(
    (category: Category, amount: number) => dispatch({ type: 'setAmount', category, amount }),
    [dispatch],
  );
  const onToggleLock = useCallback(
    (category: Category) => dispatch({ type: 'toggleLock', category }),
    [dispatch],
  );

  function commitGuests(value: string) {
    const guests = parseGuests(value);
    if (guests === null) setGuestsText(String(plan.guests));
    else dispatch({ type: 'setGuests', guests });
  }
  function commitBudget() {
    const parsed = parseINR(budgetText);
    if (parsed === null) setBudgetText(String(plan.totalBudget));
    else dispatch({ type: 'setTotal', total: parsed });
  }
  function commitPerPlate() {
    const parsed = perPlateText.trim() === '0' ? 0 : parseINR(perPlateText);
    if (parsed === null) setPerPlateText(String(Math.round(plan.perPlate)));
    else dispatch({ type: 'setPerPlate', perPlate: parsed });
  }

  const allocatedTotal = needs.reduce((s, n) => s + plan.allocation[n.category], 0);
  const over = status.overBy > 0;
  const optionsRef = useRef<HTMLDivElement>(null);
  const showOptions = () => {
    optionsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    optionsRef.current?.focus({ preventScroll: true });
  };

  return (
    <div className="space-y-6">
      <BudgetSummaryCard
        plan={plan}
        status={status}
        categoryCount={needs.length}
        allocatedTotal={allocatedTotal}
        today={today}
        onReplacePlan={(next) => dispatch({ type: 'replace', plan: next })}
      />

      <div
        role="status"
        aria-live="polite"
        data-testid="over-budget-region"
        className="sticky top-20 z-20"
      >
        {over ? (
          <div className="flex h-[4.75rem] items-center gap-3.5 rounded-2xl border border-warn/40 bg-warn-soft/95 px-5 text-warn shadow-elevated backdrop-blur-md">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warn text-on-accent">
              <Icon name="alert" className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold sm:text-base">
                Over budget by {formatINR(status.overBy)}
              </p>
              <p className="truncate text-xs font-medium sm:text-sm">
                {status.overByPct}% of your total. Nothing was changed automatically.
              </p>
            </div>
            <button
              type="button"
              className="btn-primary min-h-10 shrink-0 border border-warn/30 bg-warn text-on-accent shadow-sm hover:bg-warn/90"
              onClick={showOptions}
            >
              Options
            </button>
          </div>
        ) : (
          <div className="flex h-[4.75rem] items-center gap-3.5 rounded-2xl border border-ok/30 bg-card/95 px-5 text-ink-soft shadow-sm backdrop-blur-md">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ok-soft text-ok">
              <Icon name="check" className="h-5 w-5 text-ok" />
            </div>
            <p className="truncate text-sm font-semibold text-ink">
              Within budget. Everything adds up to {formatINR(status.total)}.
            </p>
          </div>
        )}
      </div>

      <section aria-labelledby="cats-h">
        <h2 id="cats-h" className="text-lg font-bold sm:text-xl">
          Category-wise allocation
        </h2>
        <p className="mb-4 mt-1 text-xs text-ink-soft sm:text-sm">
          Move one slider and unlocked categories adjust proportionally. Lock a category to protect
          it.
        </p>
        <div className="card divide-y divide-line/60 !p-0 shadow-card">
          {needs.map((need) => (
            <CategoryRow
              key={need.category}
              occasion={plan.occasion}
              category={need.category}
              amount={plan.allocation[need.category]}
              total={plan.totalBudget}
              locked={plan.locked.includes(need.category)}
              need={need}
              reason={
                reasonMap.get(need.category) ?? defaultReasonFor(plan.occasion, need.category)
              }
              swatchClass={SWATCH_CLASS[need.category]}
              onChange={onChange}
              onToggleLock={onToggleLock}
            />
          ))}
        </div>
        <p className="mt-3 text-xs text-ink-soft">
          Adapted for {eventTypeLabel(plan.occasion, plan.customEventName).toLowerCase()} and stays
          marked as Estimate until you accept a vendor quotation.
        </p>
      </section>

      <section className="card" aria-labelledby="controls-h">
        <h2 id="controls-h" className="text-lg font-bold sm:text-xl">
          Guests and totals
        </h2>
        <div className="mt-4 grid gap-5 sm:grid-cols-3">
          <Field label="Number of guests">
            {(p) => (
              <input
                {...p}
                className="input font-semibold"
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_GUESTS}
                value={guestsText}
                onChange={(e) => {
                  setGuestsText(e.target.value);
                  const guests = parseGuests(e.target.value);
                  if (guests !== null) dispatch({ type: 'setGuests', guests });
                }}
                onBlur={(e) => commitGuests(e.target.value)}
              />
            )}
          </Field>
          <Field label="Total budget (₹)" hint="Try 8 lakh or 8,00,000">
            {(p) => (
              <input
                {...p}
                className="input font-semibold"
                value={budgetText}
                onChange={(e) => setBudgetText(e.target.value)}
                onBlur={commitBudget}
                onKeyDown={(e) => e.key === 'Enter' && commitBudget()}
              />
            )}
          </Field>
          <Field
            label="Catering cost per plate (₹)"
            hint="Starts from your catering share. Edit if you know better."
          >
            {(p) => (
              <input
                {...p}
                className="input font-semibold"
                value={perPlateText}
                onChange={(e) => setPerPlateText(e.target.value)}
                onBlur={commitPerPlate}
                onKeyDown={(e) => e.key === 'Enter' && commitPerPlate()}
              />
            )}
          </Field>
        </div>
        <div className="mt-5 rounded-2xl border border-line bg-paper/60 p-4">
          <p className="tabular text-sm font-medium text-ink" data-testid="guest-impact">
            {plan.guests} guests × {formatINR(Math.round(impact.perPlate))} per plate needs{' '}
            <strong className="font-bold text-accent">{formatINR(impact.requiredCatering)}</strong>{' '}
            for catering. You have budgeted{' '}
            <strong className="font-bold text-ink">{formatINR(impact.currentCatering)}</strong>
            {impact.overBy > 0 ? (
              <>
                :{' '}
                <span className="inline-flex items-center gap-1 font-bold text-warn">
                  <Icon name="alert" className="h-4 w-4" />
                  {formatINR(impact.overBy)} short.
                </span>
              </>
            ) : (
              '. That covers it.'
            )}
          </p>
        </div>
      </section>

      {over && (
        <div id="tradeoffs" ref={optionsRef} tabIndex={-1} className="outline-none">
          <TradeoffPanel
            plan={plan}
            options={options}
            overBy={status.overBy}
            onApply={(option) => dispatch({ type: 'applyOption', option })}
          />
        </div>
      )}
    </div>
  );
}
