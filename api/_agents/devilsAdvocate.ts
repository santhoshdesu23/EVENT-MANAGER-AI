import {
  DevilsAdvocateOutputSchema,
  type DeliverableKey,
  type DevilsAdvocateOutput,
  type MastermindOutput,
  type OrchestratePlanRequest,
  type OrchestrationEvent,
  type ReviewFinding,
  type WorkhorseOutput,
} from '../../src/schemas/index.js';
import { auditDeliverables, eventTypeLabel } from '../../src/engine/index.js';
import { generateJson } from '../_lib/gemini.js';
import { wrapUserText } from '../_lib/prompts.js';
import { DEVILS_ADVOCATE_PROMPT, forwardAgentEvent } from './prompts.js';

function mergeFindings(
  deterministic: readonly ReviewFinding[],
  aiFindings: readonly ReviewFinding[],
): ReviewFinding[] {
  const seen = new Set<string>();
  const out: ReviewFinding[] = [];
  for (const finding of [...deterministic, ...aiFindings]) {
    const issueKey = `${finding.deliverable}:${finding.issue.toLowerCase()}`;
    const idKey = `${finding.deliverable}:${finding.id}`;
    if (seen.has(issueKey) || seen.has(idKey)) continue;
    seen.add(issueKey);
    seen.add(idKey);
    out.push(finding);
  }
  return out.slice(0, 20);
}

export async function runDevilsAdvocate(
  request: OrchestratePlanRequest,
  mastermind: MastermindOutput,
  workhorse: WorkhorseOutput,
  onEvent?: (event: OrchestrationEvent) => void,
  timeoutMs?: number,
  signal?: AbortSignal,
): Promise<DevilsAdvocateOutput> {
  const deterministic = auditDeliverables(request, workhorse);
  const label = eventTypeLabel(request.eventType, request.customEventName);
  const userPrompt = [
    `Event requirements: ${label} (${request.eventType}), ${request.guests} guests, totalBudget=${request.totalBudget} INR, eventDate=${request.eventDate}, today=${request.today}.`,
    request.vibe ? `Style/notes:\n${wrapUserText(request.vibe)}` : '',
    `Mastermind validation criteria:\n${JSON.stringify(mastermind.validationCriteria)}`,
    `Workhorse deliverables to audit:\n${JSON.stringify(workhorse)}`,
    `Deterministic TypeScript audit findings (must be respected; never mark approved if critical findings exist):\n${JSON.stringify(deterministic.findings)}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const aiReview = await generateJson({
    system: DEVILS_ADVOCATE_PROMPT,
    user: userPrompt,
    schema: DevilsAdvocateOutputSchema,
    timeoutMs,
    signal,
    onEvent: forwardAgentEvent('devils_advocate', onEvent),
  });

  const findings = mergeFindings(deterministic.findings, aiReview.findings);
  const passedCritical = deterministic.passedCritical && aiReview.passedCritical;
  const affectedSet = new Set<DeliverableKey>(deterministic.affectedDeliverables);
  if (!passedCritical) {
    for (const d of aiReview.affectedDeliverables) affectedSet.add(d);
    for (const f of findings) {
      if (
        f.severity === 'critical' &&
        (f.deliverable === 'schedule' ||
          f.deliverable === 'budget' ||
          f.deliverable === 'checklist')
      ) {
        affectedSet.add(f.deliverable);
      }
    }
  }
  const affectedDeliverables = passedCritical ? [] : [...affectedSet];
  const status: DevilsAdvocateOutput['status'] = !passedCritical
    ? 'changes_requested'
    : findings.length > 0
      ? 'approved_with_warnings'
      : 'approved';

  const summary =
    !deterministic.passedCritical && aiReview.passedCritical
      ? `Deterministic validation caught ${deterministic.criticalFindings.length} critical issue(s) that must be fixed.`
      : aiReview.summary;

  return {
    status,
    summary,
    passedCritical,
    affectedDeliverables,
    findings,
  };
}
