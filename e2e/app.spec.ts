import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const intake = {
  occasion: 'wedding',
  totalBudget: 800_000,
  guests: 200,
  eventDate: '2030-02-15',
  vibe: 'simple ceremony, premium food',
  nonNegotiables: ['catering'],
  city: 'Pune',
};

const mastermind = {
  planningStrategy: 'Anchor venue & catering early and protect 10% contingency.',
  constraints: ['Budget cap ₹8,00,000', '200 guests on 2030-02-15'],
  taskDecomposition: [
    {
      id: 't1',
      title: 'Lock wedding venue',
      stage: 'initial_planning',
      priority: 'high',
      assignedTo: 'Workhorse',
      dependencies: [],
      rationale: 'Venue sets capacity and catering rules.',
    },
    {
      id: 't2',
      title: 'Confirm catering menu',
      stage: 'preparation',
      priority: 'high',
      assignedTo: 'Workhorse',
      dependencies: ['t1'],
      rationale: 'Primary guest experience priority.',
    },
    {
      id: 't3',
      title: 'Verify final guest count and vendor schedule',
      stage: 'pre_event_verification',
      priority: 'high',
      assignedTo: 'Workhorse',
      dependencies: ['t2'],
      rationale: 'Prevents event-day catering or stage clashes.',
    },
  ],
  expectedScheduleStructure: {
    typicalStart: '09:00',
    typicalEnd: '22:30',
    focusBlocks: ['Welcome', 'Ceremony', 'Dinner'],
  },
  expectedBudgetStructure: {
    recommendedCategories: [
      'venue',
      'catering',
      'decor',
      'photography',
      'entertainment',
      'misc',
      'contingency',
    ],
    guidanceNotes: ['Keep 10% contingency reserve'],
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
    keyFocusAreas: ['Venue', 'Food & catering', 'Emergency contingency'],
  },
  validationCriteria: [
    'Schedule must not overlap',
    'Budget allocations must equal ₹8,00,000',
    'All checklist deadlines must precede eventDate',
  ],
};

const workhorse = {
  schedule: [
    {
      id: 's1',
      startTime: '17:00',
      endTime: '18:30',
      activity: 'Guest welcome & tea',
      description: 'Greet arriving guests in the courtyard.',
      priority: 'medium',
      dependencies: [],
    },
    {
      id: 's2',
      startTime: '18:30',
      endTime: '20:30',
      activity: 'Main wedding ceremony',
      description: 'Ceremony rituals in the mandap.',
      priority: 'high',
      dependencies: ['s1'],
    },
    {
      id: 's3',
      startTime: '20:30',
      endTime: '22:30',
      activity: 'Wedding banquet dinner',
      description: 'Seated dinner service for 200 guests.',
      priority: 'high',
      dependencies: ['s2'],
    },
  ],
  allocations: [
    {
      category: 'venue',
      allocatedAmount: 160_000,
      percentage: 20,
      reason: 'Banquet hall & courtyard rental.',
      isContingency: false,
    },
    {
      category: 'catering',
      allocatedAmount: 280_000,
      percentage: 35,
      reason: 'Dinner and refreshments for 200 guests.',
      isContingency: false,
    },
    {
      category: 'decor',
      allocatedAmount: 120_000,
      percentage: 15,
      reason: 'Mandap florals and lighting.',
      isContingency: false,
    },
    {
      category: 'photography',
      allocatedAmount: 80_000,
      percentage: 10,
      reason: 'Full-day photo and candid coverage.',
      isContingency: false,
    },
    {
      category: 'entertainment',
      allocatedAmount: 40_000,
      percentage: 5,
      reason: 'Evening acoustic and DJ sound.',
      isContingency: false,
    },
    {
      category: 'misc',
      allocatedAmount: 40_000,
      percentage: 5,
      reason: 'Stationery, favours and coordination.',
      isContingency: false,
    },
    {
      category: 'contingency',
      allocatedAmount: 80_000,
      percentage: 10,
      reason: '10% emergency buffer.',
      isContingency: true,
    },
  ],
  tasks: [
    {
      id: 'venue',
      title: 'Book venue & lock dates',
      description: 'Confirm hall availability and curfew hours.',
      stage: 'initial_planning',
      priority: 'high',
      deadline: '2029-11-15',
      responsibleRole: 'Lead Coordinator',
      category: 'venue',
      dependencies: [],
    },
    {
      id: 'caterer',
      title: 'Finalize catering tasting',
      description: 'Confirm per-plate menu for 200 guests.',
      stage: 'preparation',
      priority: 'high',
      deadline: '2029-12-20',
      responsibleRole: 'Hospitality Lead',
      category: 'catering',
      dependencies: ['venue'],
    },
    {
      id: 'verify',
      title: 'Final guest headcount & vendor walk-through',
      description: 'Lock seating and backup power 48h out.',
      stage: 'pre_event_verification',
      priority: 'high',
      deadline: '2030-02-12',
      responsibleRole: 'Lead Coordinator',
      category: 'decor',
      dependencies: ['caterer'],
    },
    {
      id: 'cleanup',
      title: 'Post-event vendor settlement',
      description: 'Settle final balances and inspect venue handover.',
      stage: 'post_event',
      priority: 'medium',
      deadline: '2030-02-15',
      responsibleRole: 'Finance Lead',
      category: 'misc',
      dependencies: ['verify'],
    },
  ],
};

const firstReview = {
  status: 'changes_requested',
  summary: 'Adjusted catering share and verification lead time.',
  passedCritical: false,
  affectedDeliverables: ['budget'],
  findings: [
    {
      id: 'f1',
      deliverable: 'budget',
      severity: 'critical',
      issue: 'Initial catering split left a rounding gap.',
      whyItMatters: 'Allocations must sum strictly to ₹8,00,000.',
      fixInstruction: 'Rebalance catering to sum cleanly to ₹8,00,000.',
    },
  ],
};

const finalReview = {
  status: 'approved',
  summary: 'Schedule, budget split, and 4 checklist stages verified.',
  passedCritical: true,
  affectedDeliverables: [],
  findings: [],
};

const orchestratedResponse = {
  mastermind,
  workhorse,
  review: finalReview,
  revisionAttempts: 1,
  history: [
    { attempt: 1, deliverablesWorked: ['schedule', 'budget', 'checklist'], review: firstReview },
    { attempt: 2, deliverablesWorked: ['budget'], review: finalReview },
  ],
};

async function mockApi(page: Page) {
  await page.route('**/api/parse-intake', (route) => route.fulfill({ json: intake }));
  await page.route('**/api/orchestrate-plan', (route) =>
    route.fulfill({
      headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8' },
      body:
        [
          {
            type: 'stage',
            agent: 'mastermind',
            stage: 'Mastermind planning',
            message: 'Mapping constraints.',
            attempt: 1,
            progressPct: 20,
          },
          { type: 'mastermind_done', data: mastermind },
          {
            type: 'workhorse_done',
            attempt: 1,
            deliverables: ['schedule', 'budget', 'checklist'],
            data: workhorse,
          },
          { type: 'review_done', attempt: 1, review: firstReview },
          { type: 'workhorse_done', attempt: 2, deliverables: ['budget'], data: workhorse },
          { type: 'review_done', attempt: 2, review: finalReview },
          { type: 'result', data: orchestratedResponse },
        ]
          .map((e) => JSON.stringify(e))
          .join('\n') + '\n',
    }),
  );
  await page.route('**/api/review-plan', (route) =>
    route.fulfill({
      json: {
        summary: 'The guest list grew, so close the budget gap first.',
        steps: [{ title: 'Close the budget gap', why: 'Catering now needs more.' }],
      },
    }),
  );
}

async function createPlan(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start Planning' }).click();
  await page.getByLabel('Event description').fill('Wedding in Pune, 200 guests, 8 lakh, Feb 2030');
  await page.getByRole('button', { name: 'Fill form from description' }).click();
  await expect(page.getByText(/Filled event type, budget, guests, date/)).toBeVisible();
  await page.getByRole('button', { name: 'Generate Plan with 3 AI Agents' }).click();
  await expect(page.getByRole('heading', { name: 'Event schedule' })).toBeVisible();
}

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await mockApi(page);
});

test('landing -> orchestrate -> over-budget options -> apply option', async ({ page }) => {
  await createPlan(page);
  await page.getByRole('tab', { name: 'Budget' }).click();
  await page.getByRole('spinbutton', { name: 'Number of guests' }).fill('260');
  await expect(page.getByText(/Over budget by ₹/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Apply' }).first().click();
  await page.getByRole('button', { name: 'Yes, apply' }).click();
  await expect(page.getByTestId('over-budget-region')).toContainText('Within budget');
});

test('AI assistant explains the plan and Agent Review shows revision history', async ({ page }) => {
  await createPlan(page);
  await page.getByRole('tab', { name: 'Agent Review' }).click();
  await expect(page.getByText('Completed after 1 correction pass.')).toBeVisible();
  await page.getByRole('tab', { name: 'AI Assistant' }).click();
  await page.getByRole('button', { name: 'Ask AI for a plan review' }).click();
  await expect(page.getByTestId('ai-review')).toContainText('Close the budget gap');
});

test('a share link reopens the same plan in a fresh browser', async ({ page, browser }) => {
  await createPlan(page);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('blocked')) },
      configurable: true,
    });
  });
  await page.getByRole('button', { name: 'Share link' }).click();
  const url = await page.getByLabel('Copy this link').inputValue();
  expect(url).toContain('#plan=');
  const fresh = await browser.newPage();
  await fresh.goto(url);
  await expect(fresh.getByText('Opened a shared plan', { exact: false })).toBeVisible();
  await expect(fresh.getByRole('heading', { name: /Wedding/ }).first()).toBeVisible();
  await fresh.close();
});

test('runs under the production CSP with no console errors or CSP violations', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(msg.text());
  });
  page.on('pageerror', (err) => problems.push(err.message));
  const response = await page.goto('/');
  expect(response?.headers()['content-security-policy']).toContain("style-src 'self';");
  await createPlan(page);
  for (const tab of [
    'Budget',
    'Checklist',
    'Vendors',
    'AI Assistant',
    'Agent Review',
    'Event setup',
  ]) {
    await page.getByRole('tab', { name: tab }).click();
  }
  await page.getByRole('button', { name: /Switch to (dark|light) theme/ }).click();
  expect(problems).toEqual([]);
});

test('no horizontal scrolling on any tab', async ({ page }) => {
  await createPlan(page);
  for (const tab of [
    'Schedule',
    'Budget',
    'Checklist',
    'Vendors',
    'AI Assistant',
    'Agent Review',
    'Event setup',
  ]) {
    await page.getByRole('tab', { name: tab }).click();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, tab).toBeLessThanOrEqual(0);
  }
});

for (const scheme of ['light', 'dark'] as const) {
  test(`axe finds no WCAG 2.1 AA issues in ${scheme} mode across tabs, over-budget, and progress modal`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/');
    await expectNoAxeViolations(page);
    await createPlan(page);
    for (const tab of [
      'Schedule',
      'Budget',
      'Checklist',
      'Vendors',
      'AI Assistant',
      'Agent Review',
      'Event setup',
    ]) {
      await page.getByRole('tab', { name: tab }).click();
      if (tab === 'Budget') {
        await page.getByRole('spinbutton', { name: 'Number of guests' }).fill('260');
        await expect(page.getByTestId('over-budget-region')).toContainText('Over budget by');
      }
      await page.waitForTimeout(350);
      await expectNoAxeViolations(page);
    }
    await page.getByRole('button', { name: /^Progress \d+%/ }).click();
    await expect(page.getByRole('dialog', { name: 'Plan progress' })).toBeVisible();
    await expectNoAxeViolations(page);
  });
}
