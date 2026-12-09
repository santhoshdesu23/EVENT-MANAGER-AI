import { MAX_GUESTS, type Category, type Intake, type Plan } from '../schemas/index.js';
import { activeCategoriesOf, allocate } from './budget.js';
import { addDays } from './dates.js';
import { ACTIVE_CATEGORIES, defaultReasonFor } from './presets.js';
import { RUN_SHEETS, TASK_TEMPLATES } from './templates.js';

/** Builds the single connected plan object from intake details (deterministic baseline). */
export function createPlan(intake: Intake): Plan {
  const priorities = [...new Set(intake.priorities)];
  const active = [...ACTIVE_CATEGORIES[intake.occasion]];
  const allocation = allocate(intake.totalBudget, intake.occasion, priorities, active);
  const customName = intake.customEventName?.trim() ?? '';
  const cityName = intake.city?.trim() ?? '';
  return {
    version: 1,
    occasion: intake.occasion,
    customEventName: customName.length > 0 ? customName : undefined,
    city: cityName.length > 0 ? cityName : undefined,
    totalBudget: intake.totalBudget,
    guests: intake.guests,
    eventDate: intake.eventDate,
    vibe: intake.vibe ?? '',
    priorities,
    activeCategories: active,
    allocation,
    allocationNotes: active.map((category) => ({
      category,
      reason: defaultReasonFor(intake.occasion, category),
    })),
    locked: [],
    contacted: [],
    perPlate: allocation.catering / intake.guests,
    schedule: RUN_SHEETS[intake.occasion].map((item) => ({
      ...item,
      dependencies: [...item.dependencies],
    })),
    tasks: TASK_TEMPLATES[intake.occasion].map((t) => ({
      ...t,
      deadline: addDays(intake.eventDate, -t.leadDays),
      dependsOn: [...t.dependsOn],
      status: 'todo' as const,
    })),
    quotes: [],
  };
}

/** Guest count from user text: a whole number from 1 to MAX_GUESTS, otherwise null. */
export function parseGuests(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n >= 1 && n <= MAX_GUESTS ? n : null;
}

export type BudgetTier = 'modest' | 'comfortable' | 'premium';

/** Rough per-guest spending band (rupees per head) used to tune AI ideas, never to price anything. */
export function budgetTier(plan: Pick<Plan, 'totalBudget' | 'guests'>): BudgetTier {
  const perGuest = plan.totalBudget / Math.max(1, plan.guests);
  if (perGuest < 2000) return 'modest';
  if (perGuest < 5000) return 'comfortable';
  return 'premium';
}

export interface Readiness {
  tasksDone: number;
  tasksTotal: number;
  quotesVerified: number;
  quotesTotal: number;
  percent: number;
}

/** Plan readiness for the header: tasks done plus active categories backed by a verified quote. */
export function planReadiness(plan: Plan): Readiness {
  const quotable = activeCategoriesOf(plan).filter((c): c is Category => c !== 'contingency');
  const verified = quotable.filter((c) =>
    plan.quotes.some((q) => q.category === c && q.accepted),
  ).length;
  const done = plan.tasks.filter((t) => t.status === 'done').length;
  const total = plan.tasks.length + quotable.length;
  return {
    tasksDone: done,
    tasksTotal: plan.tasks.length,
    quotesVerified: verified,
    quotesTotal: quotable.length,
    percent: total > 0 ? Math.round(((done + verified) / total) * 100) : 0,
  };
}
