import { detectCycles, zeroAllocation } from '../engine/index.js';
import { CATEGORIES, PlanSchema, type Plan } from '../schemas/index.js';

const LEGACY_OCCASION: Record<string, string> = {
  kids_birthday: 'birthday',
  milestone: 'anniversary',
};

/** Normalizes legacy v1 occasion names and allocation keys before Zod validation. */
function normalizeLegacyPlan(data: unknown): unknown {
  if (typeof data !== 'object' || data === null) return data;
  const obj = { ...(data as Record<string, unknown>) };
  if (typeof obj.occasion === 'string' && obj.occasion in LEGACY_OCCASION) {
    obj.occasion = LEGACY_OCCASION[obj.occasion];
  }
  if (typeof obj.allocation === 'object' && obj.allocation !== null) {
    obj.allocation = { ...zeroAllocation(), ...(obj.allocation as Record<string, unknown>) };
  }
  return obj;
}

/** Structural checks the schema cannot express: the engine assumes these hold. */
export function planIsConsistent(plan: Plan): boolean {
  const sum = CATEGORIES.reduce((s, c) => s + plan.allocation[c], 0);
  if (sum !== plan.totalBudget) return false;
  const ids = new Set(plan.tasks.map((t) => t.id));
  if (ids.size !== plan.tasks.length) return false;
  if (plan.tasks.some((t) => t.dependsOn.some((d) => !ids.has(d) || d === t.id))) return false;
  if (detectCycles(plan.tasks).length > 0) return false;
  const quoteIds = new Set(plan.quotes.map((q) => q.id));
  return quoteIds.size === plan.quotes.length;
}

/** Validates untrusted data (share link, localStorage) into a usable plan, or null. */
export function parsePlan(data: unknown): Plan | null {
  const result = PlanSchema.safeParse(normalizeLegacyPlan(data));
  return result.success && planIsConsistent(result.data) ? result.data : null;
}
