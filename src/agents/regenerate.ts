import {
  activeCategoriesOf,
  applyWorkhorseAllocations,
  categoryLabel,
  defaultReasonFor,
  reviewStatusFor,
  timeToMinutes,
  toPlanTasks,
} from '../engine/index.js';
import { regenerateSectionApi } from '../lib/api.js';
import type {
  DeliverableKey,
  MastermindOutput,
  OrchestratePlanRequest,
  Plan,
  WorkhorseOutput,
} from '../schemas/index.js';

function buildMastermindSnapshot(plan: Plan): MastermindOutput {
  const active = activeCategoriesOf(plan);
  const firstStart = plan.schedule[0]?.startTime ?? '09:00';
  const lastEnd = plan.schedule[plan.schedule.length - 1]?.endTime ?? '21:00';
  return {
    planningStrategy:
      plan.agentSummary?.planningStrategy ??
      `Plan ${plan.occasion} for ${plan.guests} guests within ${plan.totalBudget} INR.`,
    constraints: plan.agentSummary?.constraints.length
      ? plan.agentSummary.constraints
      : [`Total budget ceiling: ${plan.totalBudget} INR`, `Event date: ${plan.eventDate}`],
    taskDecomposition: plan.tasks.slice(0, 12).map((t) => ({
      id: t.id,
      title: t.title,
      stage: t.stage,
      priority: t.priority,
      assignedTo: 'Workhorse',
      dependencies: t.dependsOn.slice(0, 10),
      rationale: t.description ?? categoryLabel(plan.occasion, t.category),
    })),
    expectedScheduleStructure: {
      typicalStart: firstStart,
      typicalEnd: lastEnd,
      focusBlocks: plan.schedule.slice(0, 8).map((s) => s.activity),
    },
    expectedBudgetStructure: {
      recommendedCategories: active.length >= 3 ? active : ['venue', 'catering', 'contingency'],
      guidanceNotes: [`Maintain contingency reserve`, `Keep total strictly at ${plan.totalBudget}`],
    },
    expectedChecklistStructure: {
      stages: [
        'initial_planning',
        'preparation',
        'arrangements',
        'pre_event_verification',
        'event_day',
        'post_event',
      ],
      keyFocusAreas: active.slice(0, 6).map((c) => categoryLabel(plan.occasion, c)),
    },
    validationCriteria: plan.agentSummary?.validationCriteria.length
      ? plan.agentSummary.validationCriteria
      : [
          'Schedule must be non-overlapping and chronological',
          'Budget allocations must sum strictly to totalBudget',
          'Checklist deadlines must fall on or before eventDate',
        ],
  };
}

function buildWorkhorseSnapshot(plan: Plan): WorkhorseOutput {
  const active = activeCategoriesOf(plan);
  const reasonMap = new Map(plan.allocationNotes.map((n) => [n.category, n.reason]));
  return {
    schedule: plan.schedule,
    allocations: active.map((category) => {
      const amount = plan.allocation[category];
      const pct = Math.round((amount / Math.max(1, plan.totalBudget)) * 1000) / 10;
      return {
        category,
        allocatedAmount: amount,
        percentage: pct,
        reason: reasonMap.get(category) ?? defaultReasonFor(plan.occasion, category),
        isContingency: category === 'contingency',
      };
    }),
    tasks: plan.tasks.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description ?? t.title,
      stage: t.stage,
      priority: t.priority,
      deadline: t.deadline ?? plan.eventDate,
      responsibleRole: t.responsibleRole ?? t.assignee ?? 'Event Coordinator',
      category: t.category,
      dependencies: t.dependsOn,
    })),
  };
}

export async function regeneratePlanSection(
  plan: Plan,
  section: DeliverableKey,
  today: string,
  feedback?: string,
  signal?: AbortSignal,
): Promise<Plan> {
  const request: OrchestratePlanRequest = {
    eventType: plan.occasion,
    customEventName: plan.customEventName,
    city: plan.city,
    eventDate: plan.eventDate,
    totalBudget: plan.totalBudget,
    guests: plan.guests,
    vibe: plan.vibe,
    priorities: plan.priorities.filter(
      (c): c is Exclude<typeof c, 'contingency'> => c !== 'contingency',
    ),
    today,
  };
  const response = await regenerateSectionApi(
    {
      request,
      section,
      mastermind: buildMastermindSnapshot(plan),
      current: buildWorkhorseSnapshot(plan),
      ...(feedback?.trim() ? { feedback: feedback.trim() } : {}),
    },
    { signal },
  );

  const next: Plan = { ...plan };
  if (section === 'schedule') {
    next.schedule = [...response.workhorse.schedule].sort(
      (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime),
    );
  } else if (section === 'budget') {
    const applied = applyWorkhorseAllocations(
      response.workhorse.allocations,
      plan.occasion,
      plan.totalBudget,
    );
    next.allocation = applied.allocation;
    next.activeCategories = applied.activeCategories;
    next.allocationNotes = applied.allocationNotes;
    next.locked = [];
    next.perPlate = applied.allocation.catering / Math.max(1, plan.guests);
  } else {
    next.tasks = toPlanTasks(response.workhorse.tasks, plan.eventDate);
  }

  if (plan.agentSummary) {
    next.agentSummary = {
      ...plan.agentSummary,
      reviewStatus: reviewStatusFor(response.review),
      summary: response.review.summary,
      findings: response.review.findings,
    };
  }
  return next;
}
