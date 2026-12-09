import {
  CATEGORIES,
  type Allocation,
  type Category,
  type EventType,
  type Plan,
} from '../schemas/index.js';
import { apportion, type Share } from './money.js';
import { ACTIVE_CATEGORIES, ALLOCATION_PRESETS } from './presets.js';
import { effectiveCost } from './quotes.js';

export const PRIORITY_WEIGHT = 1.25;
export const CONTINGENCY_PCT = 10;

export interface BudgetChange {
  category: Category;
  delta: number;
}

function sum(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

export function zeroAllocation(): Allocation {
  return {
    venue: 0,
    catering: 0,
    decor: 0,
    photography: 0,
    entertainment: 0,
    invitations: 0,
    transportation: 0,
    logistics: 0,
    misc: 0,
    contingency: 0,
  };
}

export function toAllocation(parts: readonly Share<Category>[]): Allocation {
  const allocation = zeroAllocation();
  for (const { item, share } of parts) allocation[item] = share;
  return allocation;
}

/** Active budget categories for a plan, preserving canonical order. */
export function activeCategoriesOf(
  plan: Pick<Plan, 'occasion' | 'activeCategories' | 'allocation' | 'quotes'>,
): Category[] {
  const base = new Set<Category>(plan.activeCategories ?? ACTIVE_CATEGORIES[plan.occasion]);
  for (const c of CATEGORIES) {
    if (plan.allocation[c] > 0 || plan.quotes.some((q) => q.category === c && q.accepted)) {
      base.add(c);
    }
  }
  return CATEGORIES.filter((c) => base.has(c));
}

/**
 * Preset split with priority categories weighted x1.25, non-contingency renormalised to 90%,
 * contingency fixed at 10%. Integer rupees; parts always sum to `total`.
 */
export function allocate(
  total: number,
  occasion: EventType,
  priorities: readonly Category[],
  categories: readonly Category[] = ACTIVE_CATEGORIES[occasion],
): Allocation {
  const active = CATEGORIES.filter((c) => categories.includes(c));
  if (active.length === 0) return zeroAllocation();
  const hasContingency = active.includes('contingency');
  const preset = ALLOCATION_PRESETS[occasion];
  const weightOf = (c: Category) => {
    const base = preset[c] > 0 ? preset[c] : 10;
    return base * (priorities.includes(c) ? PRIORITY_WEIGHT : 1);
  };
  const flexible = active.filter((c) => c !== 'contingency');
  const weightSum = sum(flexible.map(weightOf));
  const flexShare = hasContingency ? 100 - CONTINGENCY_PCT : 100;
  const percentOf = (c: Category) =>
    c === 'contingency' ? CONTINGENCY_PCT : (weightOf(c) / weightSum) * flexShare;
  return toAllocation(apportion(active, percentOf, total));
}

export interface RedistributeResult {
  allocation: Allocation;
  capped: boolean;
  maxAllowed: number;
  minAllowed: number;
  applied: number;
  changes: BudgetChange[];
}

/**
 * Sets `category` to `newAmount`, spreading the difference over unlocked active categories in
 * proportion to their current amounts. Nothing goes below zero; the total never changes.
 */
export function redistribute(
  allocation: Allocation,
  category: Category,
  newAmount: number,
  locked: readonly Category[],
  activeCategories: readonly Category[] = CATEGORIES,
): RedistributeResult {
  const old = allocation[category];
  const requested = Math.max(0, Math.round(Number.isFinite(newAmount) ? newAmount : old));
  const others = activeCategories.filter((c) => c !== category && !locked.includes(c));
  const pool = sum(others.map((c) => allocation[c]));
  const isLocked = locked.includes(category) || !activeCategories.includes(category);
  const maxAllowed = isLocked ? old : old + pool;
  const minAllowed = isLocked || others.length === 0 ? old : 0;
  const applied = Math.min(maxAllowed, Math.max(minAllowed, requested));
  const delta = applied - old;
  const next: Allocation = { ...allocation, [category]: applied };
  for (const { item, share } of apportion(others, (c) => allocation[c], Math.abs(delta))) {
    next[item] -= Math.sign(delta) * share;
  }
  const changes: BudgetChange[] = CATEGORIES.map((c) => ({
    category: c,
    delta: next[c] - allocation[c],
  })).filter((ch) => ch.delta !== 0);
  return {
    allocation: next,
    capped: applied !== requested,
    maxAllowed,
    minAllowed,
    applied,
    changes,
  };
}

/** Re-scales active categories to a new total budget, keeping current proportions. */
export function setTotalBudget(plan: Plan, total: number): Plan {
  const totalBudget = Math.max(0, Math.floor(total));
  const active = activeCategoriesOf(plan);
  const currentActiveSum = sum(active.map((c) => plan.allocation[c]));
  const allocation =
    currentActiveSum === 0
      ? allocate(totalBudget, plan.occasion, plan.priorities, active)
      : toAllocation(apportion(active, (c) => plan.allocation[c], totalBudget));
  return { ...plan, totalBudget, allocation };
}

export interface GuestImpact {
  guests: number;
  perPlate: number;
  requiredCatering: number;
  currentCatering: number;
  overBy: number;
}

export function scaleGuests(plan: Plan, newGuests: number): GuestImpact {
  const guests = Math.max(1, Math.floor(newGuests));
  const requiredCatering = Math.round(plan.perPlate * guests);
  const currentCatering = plan.allocation.catering;
  return {
    guests,
    perPlate: plan.perPlate,
    requiredCatering,
    currentCatering,
    overBy: Math.max(0, requiredCatering - currentCatering),
  };
}

export interface CategoryNeed {
  category: Category;
  amount: number;
  verified: boolean;
  /** Rupees needed beyond the category's allocation. */
  shortfall: number;
  /** Unused rupees freed when a verified quote came in under allocation. */
  surplus: number;
}

/** What each active category will really cost: verified quote, guest-scaled catering, or allocation. */
export function categoryNeeds(plan: Plan): CategoryNeed[] {
  return activeCategoriesOf(plan).map((category) => {
    const accepted = plan.quotes.find((q) => q.category === category && q.accepted);
    const cost = accepted ? effectiveCost(accepted.quote, plan.guests) : null;
    let amount: number;
    let verified = false;
    if (cost != null) {
      amount = cost;
      verified = true;
    } else if (category === 'catering') {
      amount = Math.round(plan.perPlate * plan.guests);
    } else {
      amount = plan.allocation[category];
    }
    return {
      category,
      amount,
      verified,
      shortfall: Math.max(0, amount - plan.allocation[category]),
      surplus: verified ? Math.max(0, plan.allocation[category] - amount) : 0,
    };
  });
}

export interface BudgetStatus {
  total: number;
  committed: number;
  estimated: number;
  overBy: number;
  overByPct: number;
  verifiedSurplus: number;
}

export function budgetStatus(plan: Plan): BudgetStatus {
  const needs = categoryNeeds(plan);
  const committed = sum(needs.filter((n) => n.verified).map((n) => n.amount));
  const estimated = sum(needs.filter((n) => !n.verified).map((n) => n.amount));
  const overBy = sum(needs.map((n) => n.shortfall));
  const verifiedSurplus = sum(needs.map((n) => n.surplus));
  const overByPct =
    plan.totalBudget > 0
      ? Math.round((overBy / plan.totalBudget) * 1000) / 10
      : overBy > 0
        ? 100
        : 0;
  return { total: plan.totalBudget, committed, estimated, overBy, overByPct, verifiedSurplus };
}
