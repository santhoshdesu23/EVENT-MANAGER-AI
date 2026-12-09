import {
  OrchestratedPlanResponseSchema,
  RegenerateSectionResponseSchema,
  type DeliverableKey,
  type OrchestratePlanRequest,
  type OrchestratedPlanResponse,
  type OrchestrationEvent,
  type RegenerateSectionRequest,
  type RegenerateSectionResponse,
  type RevisionHistoryEntry,
} from '../../src/schemas/index.js';
import { ApiFailure } from '../_lib/http.js';
import { runDevilsAdvocate } from './devilsAdvocate.js';
import { runMastermind } from './mastermind.js';
import { runWorkhorseInitial, runWorkhorseRevision } from './workhorse.js';

/** Maximum correction cycles allowed after initial Workhorse generation. */
export const MAX_REVISIONS = 2;
/** Overall server budget within Vercel's 60s maxDuration. */
export const ORCHESTRATION_BUDGET_MS = 55_000;
const STEP_TIMEOUT_MS = 35_000;

function remainingBudget(deadline: number): number {
  const left = deadline - Date.now();
  if (left <= 0) throw new ApiFailure(504, 'AI_TIMEOUT');
  return Math.min(STEP_TIMEOUT_MS, left);
}

/**
 * Full 3-agent orchestration:
 * Mastermind -> Workhorse -> Devil's Advocate -> (bounded Workhorse revisions -> Devil's Advocate).
 */
export async function orchestratePlan(
  request: OrchestratePlanRequest,
  onEvent?: (event: OrchestrationEvent) => void,
  signal?: AbortSignal,
): Promise<OrchestratedPlanResponse> {
  const deadline = Date.now() + ORCHESTRATION_BUDGET_MS;

  onEvent?.({
    type: 'stage',
    agent: 'mastermind',
    stage: 'Analyzing requirements & decomposing planning work',
    message: 'Mastermind is structuring constraints, priorities, and deliverables.',
    attempt: 1,
    progressPct: 10,
  });
  const mastermind = await runMastermind(request, onEvent, remainingBudget(deadline), signal);
  onEvent?.({ type: 'mastermind_done', data: mastermind });

  onEvent?.({
    type: 'stage',
    agent: 'workhorse',
    stage: 'Generating schedule, budget split & checklist',
    message: 'Workhorse is executing Mastermind’s assignments.',
    attempt: 1,
    progressPct: 35,
  });
  let workhorse = await runWorkhorseInitial(
    request,
    mastermind,
    onEvent,
    remainingBudget(deadline),
    signal,
  );
  let activeDeliverables: DeliverableKey[] = ['schedule', 'budget', 'checklist'];
  onEvent?.({
    type: 'workhorse_done',
    attempt: 1,
    deliverables: activeDeliverables,
    data: workhorse,
  });

  const history: RevisionHistoryEntry[] = [];
  let revisionAttempts = 0;
  let review = await runDevilsAdvocate(
    request,
    mastermind,
    workhorse,
    onEvent,
    remainingBudget(deadline),
    signal,
  );
  onEvent?.({
    type: 'stage',
    agent: 'devils_advocate',
    stage: 'Reviewing schedule, budget, checklist & alignment',
    message: 'Devil’s Advocate completed initial quality review.',
    attempt: 1,
    progressPct: 60,
  });
  onEvent?.({ type: 'review_done', attempt: 1, review });
  history.push({ attempt: 1, deliverablesWorked: activeDeliverables, review });

  while (!review.passedCritical && revisionAttempts < MAX_REVISIONS) {
    if (signal?.aborted) throw new ApiFailure(499, 'INTERNAL');
    revisionAttempts += 1;
    const attempt = revisionAttempts + 1;
    const targets: DeliverableKey[] =
      review.affectedDeliverables.length > 0
        ? review.affectedDeliverables
        : ['schedule', 'budget', 'checklist'];
    activeDeliverables = targets;

    onEvent?.({
      type: 'stage',
      agent: 'workhorse',
      stage: `Revising ${targets.join(', ')}`,
      message: `Devil’s Advocate requested fixes on ${targets.join(', ')}.`,
      attempt,
      progressPct: Math.min(85, 60 + revisionAttempts * 15),
    });
    workhorse = await runWorkhorseRevision(
      request,
      mastermind,
      workhorse,
      targets,
      review.findings,
      undefined,
      onEvent,
      remainingBudget(deadline),
      signal,
    );
    onEvent?.({ type: 'workhorse_done', attempt, deliverables: targets, data: workhorse });

    onEvent?.({
      type: 'stage',
      agent: 'devils_advocate',
      stage: `Re-reviewing corrected ${targets.join(', ')}`,
      message: 'Devil’s Advocate is validating the revised outputs.',
      attempt,
      progressPct: Math.min(95, 70 + revisionAttempts * 15),
    });
    review = await runDevilsAdvocate(
      request,
      mastermind,
      workhorse,
      onEvent,
      remainingBudget(deadline),
      signal,
    );
    onEvent?.({ type: 'review_done', attempt, review });
    history.push({ attempt, deliverablesWorked: targets, review });
  }

  return OrchestratedPlanResponseSchema.parse({
    mastermind,
    workhorse,
    review,
    revisionAttempts,
    history,
  });
}

/** Regenerates ONLY a single planning deliverable and validates it with Devil's Advocate. */
export async function regenerateSingleSection(
  input: RegenerateSectionRequest,
  onEvent?: (event: OrchestrationEvent) => void,
  signal?: AbortSignal,
): Promise<RegenerateSectionResponse> {
  const deadline = Date.now() + ORCHESTRATION_BUDGET_MS;
  onEvent?.({
    type: 'stage',
    agent: 'workhorse',
    stage: `Regenerating ${input.section}`,
    message: `Workhorse is updating only the ${input.section}.`,
    attempt: 1,
    progressPct: 35,
  });
  let workhorse = await runWorkhorseRevision(
    input.request,
    input.mastermind,
    input.current,
    [input.section],
    [],
    input.feedback,
    onEvent,
    remainingBudget(deadline),
    signal,
  );
  onEvent?.({ type: 'workhorse_done', attempt: 1, deliverables: [input.section], data: workhorse });

  onEvent?.({
    type: 'stage',
    agent: 'devils_advocate',
    stage: `Validating updated ${input.section}`,
    message: `Devil’s Advocate is checking the updated ${input.section}.`,
    attempt: 1,
    progressPct: 75,
  });
  let review = await runDevilsAdvocate(
    input.request,
    input.mastermind,
    workhorse,
    onEvent,
    remainingBudget(deadline),
    signal,
  );
  onEvent?.({ type: 'review_done', attempt: 1, review });

  if (!review.passedCritical) {
    workhorse = await runWorkhorseRevision(
      input.request,
      input.mastermind,
      workhorse,
      [input.section],
      review.findings,
      input.feedback,
      onEvent,
      remainingBudget(deadline),
      signal,
    );
    onEvent?.({
      type: 'workhorse_done',
      attempt: 2,
      deliverables: [input.section],
      data: workhorse,
    });
    review = await runDevilsAdvocate(
      input.request,
      input.mastermind,
      workhorse,
      onEvent,
      remainingBudget(deadline),
      signal,
    );
    onEvent?.({ type: 'review_done', attempt: 2, review });
  }

  return RegenerateSectionResponseSchema.parse({
    section: input.section,
    workhorse,
    review,
  });
}
