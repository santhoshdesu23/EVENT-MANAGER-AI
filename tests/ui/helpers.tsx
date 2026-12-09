import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { expect } from 'vitest';
import App from '../../src/App';
import type { InitialLoad } from '../../src/state/planStore';
import type { OrchestratedPlanResponse, Plan } from '../../src/schemas';
import {
  makeDevilsAdvocateOutput,
  makeMastermindOutput,
  makePlan,
  makeWorkhorseOutput,
  TODAY,
} from '../helpers';

export function renderApp(
  plan: Plan | null = null,
  notice: InitialLoad['notice'] = null,
  startOnSetup = true,
) {
  const user = userEvent.setup();
  const view = render(
    <App
      initial={{ plan, notice, sharedPreview: false }}
      today={TODAY}
      startOnSetup={startOnSetup}
    />,
  );
  return { user, ...view };
}

export function renderLanding(
  notice: InitialLoad['notice'] = null,
  storedPlan: Plan | null = null,
) {
  const user = userEvent.setup();
  const view = render(
    <App initial={{ plan: null, storedPlan, sharedPreview: false, notice }} today={TODAY} />,
  );
  return { user, ...view };
}

export function renderWithPlan(over: Parameters<typeof makePlan>[0] = {}) {
  return renderApp(makePlan(over));
}

export function makeOrchestratedResponse(
  over: Partial<OrchestratedPlanResponse> = {},
): OrchestratedPlanResponse {
  const review = makeDevilsAdvocateOutput();
  return {
    mastermind: makeMastermindOutput(),
    workhorse: makeWorkhorseOutput(),
    review,
    revisionAttempts: 0,
    history: [{ attempt: 1, deliverablesWorked: ['schedule', 'budget', 'checklist'], review }],
    ...over,
  };
}

export function ndjsonResponse(events: unknown[], status = 200): Response {
  const body = `${events.map((e) => JSON.stringify(e)).join('\n')}\n`;
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8' },
  });
}

export async function expectNoA11yViolations(container: HTMLElement) {
  const results = await axe(container);
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** First match from a getAll* query, failing loudly instead of using a non-null assertion. */
export function first<T>(items: readonly T[]): T {
  const item = items[0];
  if (item === undefined) throw new Error('Expected at least one match');
  return item;
}
