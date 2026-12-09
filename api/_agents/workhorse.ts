import { z } from 'zod';
import {
  WorkhorseBudgetSchema,
  WorkhorseChecklistSchema,
  WorkhorseOutputSchema,
  WorkhorseScheduleSchema,
  type DeliverableKey,
  type MastermindOutput,
  type OrchestratePlanRequest,
  type OrchestrationEvent,
  type ReviewFinding,
  type WorkhorseBudgetAllocation,
  type WorkhorseOutput,
} from '../../src/schemas/index.js';
import {
  diffDays,
  eventTypeLabel,
  formatINR,
  reconcileBudgetAllocations,
} from '../../src/engine/index.js';
import { generateJson } from '../_lib/gemini.js';
import { wrapUserText } from '../_lib/prompts.js';
import {
  WORKHORSE_INITIAL_PROMPT,
  WORKHORSE_REVISION_PROMPT,
  forwardAgentEvent,
} from './prompts.js';

const WorkhorseScheduleBudgetSchema = z.object({
  schedule: WorkhorseScheduleSchema.shape.schedule,
  allocations: WorkhorseBudgetSchema.shape.allocations,
});
const WorkhorseScheduleChecklistSchema = z.object({
  schedule: WorkhorseScheduleSchema.shape.schedule,
  tasks: WorkhorseChecklistSchema.shape.tasks,
});
const WorkhorseBudgetChecklistSchema = z.object({
  allocations: WorkhorseBudgetSchema.shape.allocations,
  tasks: WorkhorseChecklistSchema.shape.tasks,
});

function subsetSchemaFor(hasSchedule: boolean, hasBudget: boolean, hasChecklist: boolean) {
  const mask = (hasSchedule ? 1 : 0) | (hasBudget ? 2 : 0) | (hasChecklist ? 4 : 0);
  switch (mask) {
    case 1:
      return WorkhorseScheduleSchema;
    case 2:
      return WorkhorseBudgetSchema;
    case 3:
      return WorkhorseScheduleBudgetSchema;
    case 4:
      return WorkhorseChecklistSchema;
    case 5:
      return WorkhorseScheduleChecklistSchema;
    case 6:
      return WorkhorseBudgetChecklistSchema;
    default:
      return WorkhorseOutputSchema;
  }
}

function maybeReconcileBudget(
  allocations: WorkhorseBudgetAllocation[],
  totalBudget: number,
): WorkhorseBudgetAllocation[] {
  const sum = allocations.reduce((s, a) => s + a.allocatedAmount, 0);
  const diff = Math.abs(sum - totalBudget);
  const tolerance = Math.max(100, Math.floor(totalBudget * 0.02));
  if (diff > 0 && diff <= tolerance && allocations.every((a) => a.allocatedAmount >= 0)) {
    return reconcileBudgetAllocations(allocations, totalBudget);
  }
  return allocations;
}

function eventContext(request: OrchestratePlanRequest, mastermind: MastermindOutput): string {
  const days = diffDays(request.today, request.eventDate);
  const label = eventTypeLabel(request.eventType, request.customEventName);
  return [
    `Event: ${label} (${request.eventType}), ${request.guests} guests, totalBudget=${request.totalBudget} INR (${formatINR(request.totalBudget)}), eventDate=${request.eventDate}, today=${request.today} (${days} days away).`,
    request.vibe ? `Style/notes:\n${wrapUserText(request.vibe)}` : '',
    `Mastermind strategy & assignments:\n${JSON.stringify(mastermind)}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export async function runWorkhorseInitial(
  request: OrchestratePlanRequest,
  mastermind: MastermindOutput,
  onEvent?: (event: OrchestrationEvent) => void,
  timeoutMs?: number,
  signal?: AbortSignal,
): Promise<WorkhorseOutput> {
  const result = await generateJson({
    system: WORKHORSE_INITIAL_PROMPT,
    user: eventContext(request, mastermind),
    schema: WorkhorseOutputSchema,
    timeoutMs,
    signal,
    onEvent: forwardAgentEvent('workhorse', onEvent),
  });
  return {
    ...result,
    allocations: maybeReconcileBudget(result.allocations, request.totalBudget),
  };
}

/** Revises ONLY the deliverables listed in `targets`, avoiding unnecessary regeneration. */
export async function runWorkhorseRevision(
  request: OrchestratePlanRequest,
  mastermind: MastermindOutput,
  current: WorkhorseOutput,
  targets: readonly DeliverableKey[],
  findings: readonly ReviewFinding[],
  feedback?: string,
  onEvent?: (event: OrchestrationEvent) => void,
  timeoutMs?: number,
  signal?: AbortSignal,
): Promise<WorkhorseOutput> {
  const targetSet = new Set<DeliverableKey>(targets);
  const hasSchedule = targetSet.has('schedule');
  const hasBudget = targetSet.has('budget');
  const hasChecklist = targetSet.has('checklist');

  const relevantFindings = findings.filter(
    (f) => f.deliverable === 'alignment' || targetSet.has(f.deliverable),
  );
  const currentSubset: Partial<WorkhorseOutput> = {
    ...(hasSchedule ? { schedule: current.schedule } : {}),
    ...(hasBudget ? { allocations: current.allocations } : {}),
    ...(hasChecklist ? { tasks: current.tasks } : {}),
  };
  const user = [
    eventContext(request, mastermind),
    `Deliverables to revise ONLY: ${[...targetSet].join(', ')}`,
    `Current state of those deliverables:\n${JSON.stringify(currentSubset)}`,
    relevantFindings.length
      ? `Devil's Advocate findings to fix:\n${JSON.stringify(relevantFindings)}`
      : '',
    feedback ? `Additional user feedback:\n${wrapUserText(feedback)}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const schema = subsetSchemaFor(hasSchedule, hasBudget, hasChecklist);
  const out = await generateJson<Partial<WorkhorseOutput>>({
    system: WORKHORSE_REVISION_PROMPT,
    user,
    schema,
    timeoutMs,
    signal,
    onEvent: forwardAgentEvent('workhorse', onEvent),
  });
  return {
    schedule: out.schedule ?? current.schedule,
    allocations: out.allocations
      ? maybeReconcileBudget(out.allocations, request.totalBudget)
      : current.allocations,
    tasks: out.tasks ?? current.tasks,
  };
}
