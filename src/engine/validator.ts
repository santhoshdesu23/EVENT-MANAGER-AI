import {
  CATEGORIES,
  type AgentReviewSummary,
  type Allocation,
  type AllocationNote,
  type Category,
  type DevilsAdvocateOutput,
  type EventType,
  type OrchestratePlanRequest,
  type OrchestratedPlanResponse,
  type Plan,
  type ReviewFinding,
  type Task,
  type WorkhorseBudgetAllocation,
  type WorkhorseChecklistItem,
  type WorkhorseOutput,
} from '../schemas/index.js';
import { auditBudget, auditChecklist } from './auditBudgetChecklist.js';
import { auditSchedule, timeToMinutes } from './auditSchedule.js';
import { allocate, zeroAllocation } from './budget.js';
import { diffDays } from './dates.js';
import { largestRemainderRound } from './money.js';
import { ACTIVE_CATEGORIES } from './presets.js';

export { auditBudget, auditChecklist, auditSchedule, timeToMinutes };

export interface DeterministicAudit {
  findings: ReviewFinding[];
  criticalFindings: ReviewFinding[];
  warningFindings: ReviewFinding[];
  affectedDeliverables: ('schedule' | 'budget' | 'checklist')[];
  passedCritical: boolean;
}

/** Runs all deterministic validation rules across Workhorse deliverables. */
export function auditDeliverables(
  request: Pick<OrchestratePlanRequest, 'eventDate' | 'totalBudget' | 'today'>,
  workhorse: WorkhorseOutput,
): DeterministicAudit {
  const findings = [
    ...auditSchedule(workhorse.schedule),
    ...auditBudget(workhorse.allocations, request.totalBudget),
    ...auditChecklist(workhorse.tasks, request.eventDate, request.today),
  ];
  const criticalFindings = findings.filter((f) => f.severity === 'critical');
  const warningFindings = findings.filter((f) => f.severity === 'warning');
  const affectedDeliverables = (['schedule', 'budget', 'checklist'] as const).filter((d) =>
    criticalFindings.some((f) => f.deliverable === d),
  );
  return {
    findings,
    criticalFindings,
    warningFindings,
    affectedDeliverables,
    passedCritical: criticalFindings.length === 0,
  };
}

/** Deterministic integer-rupee normalization using largest-remainder rounding when percentages/weights exist. */
export function reconcileBudgetAllocations(
  allocations: readonly WorkhorseBudgetAllocation[],
  totalBudget: number,
): WorkhorseBudgetAllocation[] {
  if (allocations.length === 0) return [];
  const weights = allocations.map((a) =>
    a.allocatedAmount > 0 ? a.allocatedAmount : a.percentage,
  );
  const rounded = largestRemainderRound(weights, totalBudget);
  return allocations.map((a, index) => {
    const amount = rounded[index] ?? 0;
    const pct = Math.round((amount / Math.max(1, totalBudget)) * 1000) / 10;
    return { ...a, allocatedAmount: amount, percentage: pct };
  });
}

/** Converts Workhorse checklist items into interactive Plan tasks with computed lead days. */
export function toPlanTasks(items: readonly WorkhorseChecklistItem[], eventDate: string): Task[] {
  return items.map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    category: item.category,
    stage: item.stage,
    priority: item.priority,
    deadline: item.deadline,
    responsibleRole: item.responsibleRole,
    leadDays: Math.min(1000, Math.max(0, diffDays(item.deadline, eventDate))),
    durationDays: 1,
    dependsOn: [...item.dependencies],
    status: 'todo',
  }));
}

/** Converts Workhorse category allocations into an integer Allocation map and notes list. */
export function applyWorkhorseAllocations(
  allocations: readonly WorkhorseBudgetAllocation[],
  eventType: EventType,
  totalBudget: number,
): { allocation: Allocation; activeCategories: Category[]; allocationNotes: AllocationNote[] } {
  if (allocations.length === 0) {
    const activeCategories = [...ACTIVE_CATEGORIES[eventType]];
    return {
      allocation: allocate(totalBudget, eventType, [], activeCategories),
      activeCategories,
      allocationNotes: [],
    };
  }
  const allocation = zeroAllocation();
  const activeSet = new Set<Category>();
  const allocationNotes: AllocationNote[] = [];
  for (const row of allocations) {
    allocation[row.category] = row.allocatedAmount;
    activeSet.add(row.category);
    allocationNotes.push({ category: row.category, reason: row.reason });
  }
  const activeCategories = CATEGORIES.filter((c) => activeSet.has(c));
  return { allocation, activeCategories, allocationNotes };
}

export function reviewStatusFor(review: DevilsAdvocateOutput): AgentReviewSummary['reviewStatus'] {
  if (!review.passedCritical) return 'failed_critical';
  return review.findings.length > 0 ? 'approved_with_warnings' : 'approved';
}

/** Converts a validated Workhorse + Mastermind + Devil's Advocate orchestration result into the app's Plan object. */
export function buildPlanFromOrchestration(
  request: OrchestratePlanRequest,
  orchestration: OrchestratedPlanResponse,
): Plan {
  const { allocation, activeCategories, allocationNotes } = applyWorkhorseAllocations(
    orchestration.workhorse.allocations,
    request.eventType,
    request.totalBudget,
  );
  const tasks = toPlanTasks(orchestration.workhorse.tasks, request.eventDate);
  const customName = request.customEventName?.trim() ?? '';
  const cityName = request.city?.trim() ?? '';
  return {
    version: 1,
    occasion: request.eventType,
    customEventName: customName.length > 0 ? customName : undefined,
    city: cityName.length > 0 ? cityName : undefined,
    totalBudget: request.totalBudget,
    guests: request.guests,
    eventDate: request.eventDate,
    vibe: request.vibe,
    priorities: [...new Set(request.priorities)],
    activeCategories,
    allocation,
    allocationNotes,
    locked: [],
    contacted: [],
    perPlate: allocation.catering / Math.max(1, request.guests),
    schedule: [...orchestration.workhorse.schedule].sort(
      (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime),
    ),
    tasks,
    quotes: [],
    agentSummary: {
      planningStrategy: orchestration.mastermind.planningStrategy,
      constraints: orchestration.mastermind.constraints,
      validationCriteria: orchestration.mastermind.validationCriteria,
      reviewStatus: reviewStatusFor(orchestration.review),
      revisionAttempts: orchestration.revisionAttempts,
      summary: orchestration.review.summary,
      findings: orchestration.review.findings,
    },
  };
}
