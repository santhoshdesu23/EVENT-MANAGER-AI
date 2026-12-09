import {
  MastermindOutputSchema,
  type MastermindOutput,
  type OrchestratePlanRequest,
  type OrchestrationEvent,
} from '../../src/schemas/index.js';
import { ACTIVE_CATEGORIES, diffDays, eventTypeLabel, formatINR } from '../../src/engine/index.js';
import { generateJson } from '../_lib/gemini.js';
import { wrapUserText } from '../_lib/prompts.js';
import { MASTERMIND_PROMPT, forwardAgentEvent } from './prompts.js';

export async function runMastermind(
  request: OrchestratePlanRequest,
  onEvent?: (event: OrchestrationEvent) => void,
  timeoutMs?: number,
  signal?: AbortSignal,
): Promise<MastermindOutput> {
  const daysToEvent = diffDays(request.today, request.eventDate);
  const label = eventTypeLabel(request.eventType, request.customEventName);
  const defaultCategories = ACTIVE_CATEGORIES[request.eventType];
  const userPrompt = [
    `Event facts (validated):`,
    `- Event type: ${request.eventType} (${label})`,
    `- Event date: ${request.eventDate} (today is ${request.today}; ${daysToEvent} days away)`,
    `- Total budget: ${formatINR(request.totalBudget)} (${request.totalBudget} INR)`,
    `- Guests: ${request.guests} (approx ${Math.round(request.totalBudget / request.guests)} INR/guest)`,
    `- Suggested active categories for this event type: ${defaultCategories.join(', ')}`,
    `- Priority categories requested: ${request.priorities.length ? request.priorities.join(', ') : 'none specified'}`,
    request.city ? `- City (untrusted text):\n${wrapUserText(request.city)}` : '',
    request.vibe ? `- Style / notes (untrusted text):\n${wrapUserText(request.vibe)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return generateJson({
    system: MASTERMIND_PROMPT,
    user: userPrompt,
    schema: MastermindOutputSchema,
    timeoutMs,
    signal,
    onEvent: forwardAgentEvent('mastermind', onEvent),
  });
}
