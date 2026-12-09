import { expect, test, type Page } from '@playwright/test';

/**
 * Regenerates the README screenshots in docs/screenshots. Skipped in normal runs:
 *   SCREENSHOTS=1 npx playwright test e2e/screenshots.spec.ts --project=desktop
 * The AI routes are mocked so the images are reproducible.
 */
test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1 to regenerate README images');

const intake = {
  occasion: 'wedding',
  totalBudget: 800000,
  guests: 200,
  eventDate: '2027-02-15',
  vibe: 'simple ceremony, premium food',
  nonNegotiables: ['catering'],
  city: 'Pune',
};

async function createWedding(page: Page) {
  await page.route('**/api/parse-intake', (route) => route.fulfill({ json: intake }));
  await page.route('**/api/orchestrate-plan', (route) =>
    route.fulfill({
      json: {
        mastermind: {
          planningStrategy: 'Anchor venue and catering early.',
          constraints: ['Total budget ₹8,00,000'],
          taskDecomposition: [
            {
              id: 'venue',
              title: 'Book venue',
              stage: 'initial_planning',
              priority: 'high',
              assignedTo: 'Workhorse',
              dependencies: [],
              rationale: 'Anchors date.',
            },
            {
              id: 'caterer',
              title: 'Finalize catering',
              stage: 'preparation',
              priority: 'high',
              assignedTo: 'Workhorse',
              dependencies: ['venue'],
              rationale: 'Locks food budget.',
            },
            {
              id: 'verify',
              title: 'Final headcount check',
              stage: 'pre_event_verification',
              priority: 'high',
              assignedTo: 'Workhorse',
              dependencies: ['caterer'],
              rationale: 'Prevents last-minute gaps.',
            },
          ],
          expectedScheduleStructure: {
            typicalStart: '17:00',
            typicalEnd: '22:00',
            focusBlocks: ['Welcome', 'Ceremony', 'Dinner'],
          },
          expectedBudgetStructure: {
            recommendedCategories: ['venue', 'catering', 'decor', 'contingency'],
            guidanceNotes: ['Keep 10% contingency'],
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
            keyFocusAreas: ['Venue', 'Food & catering'],
          },
          validationCriteria: [
            'Sum equals ₹8,00,000',
            'Schedule blocks do not overlap',
            'All checklist deadlines precede eventDate',
          ],
        },
        workhorse: {
          schedule: [
            {
              id: 's1',
              startTime: '17:00',
              endTime: '18:30',
              activity: 'Welcome',
              description: 'Arrive',
              priority: 'medium',
              dependencies: [],
            },
            {
              id: 's2',
              startTime: '18:30',
              endTime: '20:30',
              activity: 'Ceremony',
              description: 'Main',
              priority: 'high',
              dependencies: ['s1'],
            },
            {
              id: 's3',
              startTime: '20:30',
              endTime: '22:00',
              activity: 'Dinner',
              description: 'Feast',
              priority: 'high',
              dependencies: ['s2'],
            },
          ],
          allocations: [
            {
              category: 'venue',
              allocatedAmount: 240_000,
              percentage: 30,
              reason: 'Hall',
              isContingency: false,
            },
            {
              category: 'catering',
              allocatedAmount: 280_000,
              percentage: 35,
              reason: 'Food',
              isContingency: false,
            },
            {
              category: 'decor',
              allocatedAmount: 200_000,
              percentage: 25,
              reason: 'Decor',
              isContingency: false,
            },
            {
              category: 'contingency',
              allocatedAmount: 80_000,
              percentage: 10,
              reason: 'Buffer',
              isContingency: true,
            },
          ],
          tasks: [
            {
              id: 'venue',
              title: 'Book venue',
              description: 'Confirm hall',
              stage: 'initial_planning',
              priority: 'high',
              deadline: '2027-01-15',
              responsibleRole: 'Lead',
              category: 'venue',
              dependencies: [],
            },
            {
              id: 'caterer',
              title: 'Finalize catering',
              description: 'Menu',
              stage: 'preparation',
              priority: 'high',
              deadline: '2027-01-30',
              responsibleRole: 'Lead',
              category: 'catering',
              dependencies: ['venue'],
            },
            {
              id: 'verify',
              title: 'Final headcount check',
              description: 'Lock list',
              stage: 'pre_event_verification',
              priority: 'high',
              deadline: '2027-02-13',
              responsibleRole: 'Lead',
              category: 'decor',
              dependencies: ['caterer'],
            },
            {
              id: 'day',
              title: 'Day-of coordination',
              description: 'Run cues',
              stage: 'event_day',
              priority: 'high',
              deadline: '2027-02-15',
              responsibleRole: 'Lead',
              category: 'venue',
              dependencies: ['verify'],
            },
          ],
        },
        review: {
          status: 'approved',
          summary: 'Verified.',
          passedCritical: true,
          affectedDeliverables: [],
          findings: [],
        },
        revisionAttempts: 0,
        history: [],
      },
    }),
  );
  await page.route('**/api/ask-planner', (route) =>
    route.fulfill({
      json: {
        answer:
          'Aapka catering 60 extra guests ki wajah se short hai. Budget tab mein "Reduce guests" ya "Trim flexible categories" option dekhiye, phir venue aur caterer ko pehle confirm kijiye.',
      },
    }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Start Planning' }).click();
  await page.getByLabel('Event description').fill('Shaadi in Pune, 200 guests, 8 lakh, mid-Feb');
  await page.getByRole('button', { name: 'Fill form from description' }).click();
  await expect(page.getByText(/Filled event type/)).toBeVisible();
  await page.getByRole('button', { name: 'Generate Plan with 3 AI Agents' }).click();
  await page.getByRole('tab', { name: 'Budget' }).click();
  await page.getByRole('spinbutton', { name: 'Number of guests' }).fill('260');
}

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `docs/screenshots/${name}.jpg`, type: 'jpeg', quality: 82 });

test('assistant, light, desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await createWedding(page);
  await page.getByRole('tab', { name: 'AI Assistant' }).click();
  await page.getByRole('button', { name: 'Are we over budget?' }).click();
  await expect(page.getByRole('log', { name: 'Conversation' })).toContainText('Aapka catering');
  await shot(page, 'assistant-light');
});

test('checklist with a delay, dark, desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await createWedding(page);
  await page.getByRole('tab', { name: 'Checklist' }).click();
  const venue = page.getByTestId('task-venue');
  await venue.getByRole('button', { name: 'Mark delayed' }).click();
  await venue.getByLabel('Delayed by (days)').fill('40');
  await venue.getByRole('button', { name: 'Apply delay' }).click();
  await page.getByRole('heading', { name: 'Actionable task checklist' }).scrollIntoViewIfNeeded();
  await shot(page, 'timeline-dark');
});

test('budget on a phone, light', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await createWedding(page);
  await page.getByRole('heading', { name: 'Category-wise allocation' }).scrollIntoViewIfNeeded();
  await shot(page, 'budget-mobile');
});
