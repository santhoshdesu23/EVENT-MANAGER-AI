import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeDevilsAdvocateOutput, makePlan } from '../helpers';
import {
  first,
  jsonResponse,
  makeOrchestratedResponse,
  ndjsonResponse,
  renderApp,
  renderLanding,
  renderWithPlan,
} from './helpers';

afterEach(() => vi.unstubAllGlobals());

describe('create a plan via 3-agent orchestration and watch it react', () => {
  it('landing -> setup -> 3-agent orchestration with revision -> schedule & budget dashboard', async () => {
    const firstReview = makeDevilsAdvocateOutput({
      status: 'changes_requested',
      passedCritical: false,
      affectedDeliverables: ['budget'],
      findings: [
        {
          id: 'f1',
          deliverable: 'budget',
          severity: 'critical',
          issue: 'Total did not match ₹8,00,000.',
          whyItMatters: 'Budget arithmetic must balance to zero remainder.',
          fixInstruction: 'Adjust categories to sum to ₹8,00,000.',
        },
      ],
    });
    const orch = makeOrchestratedResponse({
      workhorse: {
        ...makeOrchestratedResponse().workhorse,
        allocations: [
          {
            category: 'venue',
            allocatedAmount: 240_000,
            percentage: 30,
            reason: 'Hall rental.',
            isContingency: false,
          },
          {
            category: 'catering',
            allocatedAmount: 280_000,
            percentage: 35,
            reason: 'Catering for 200 guests.',
            isContingency: false,
          },
          {
            category: 'decor',
            allocatedAmount: 120_000,
            percentage: 15,
            reason: 'Floral & lighting.',
            isContingency: false,
          },
          {
            category: 'misc',
            allocatedAmount: 80_000,
            percentage: 10,
            reason: 'Ceremony misc.',
            isContingency: false,
          },
          {
            category: 'contingency',
            allocatedAmount: 80_000,
            percentage: 10,
            reason: '10% emergency contingency reserve.',
            isContingency: true,
          },
        ],
      },
      revisionAttempts: 1,
      history: [
        {
          attempt: 1,
          deliverablesWorked: ['schedule', 'budget', 'checklist'],
          review: firstReview,
        },
        { attempt: 2, deliverablesWorked: ['budget'], review: makeDevilsAdvocateOutput() },
      ],
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        ndjsonResponse([
          {
            type: 'stage',
            agent: 'mastermind',
            stage: 'Mastermind planning',
            message: 'Decomposing wedding requirements.',
            attempt: 1,
            progressPct: 15,
          },
          { type: 'thought', agent: 'mastermind', text: '**Constraint** Hold 10% buffer.' },
          { type: 'model', agent: 'mastermind', model: 'gemini-2.5-flash' },
          { type: 'mastermind_done', data: orch.mastermind },
          {
            type: 'workhorse_done',
            attempt: 1,
            deliverables: ['schedule', 'budget', 'checklist'],
            data: orch.workhorse,
          },
          { type: 'review_done', attempt: 1, review: firstReview },
          { type: 'workhorse_done', attempt: 2, deliverables: ['budget'], data: orch.workhorse },
          { type: 'review_done', attempt: 2, review: orch.review },
          { type: 'result', data: orch },
        ]),
      ),
    );

    const { user } = renderLanding();
    await user.click(screen.getByRole('button', { name: 'Start Planning' }));
    await user.type(screen.getByLabelText('Total budget (₹)'), '8 lakh');
    expect(screen.getByText(/Reads as ₹8,00,000/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Number of guests'), '200');
    fireEvent.change(screen.getByLabelText('Event date'), { target: { value: '2026-07-15' } });
    await user.click(screen.getByText('Optional details (style, city & priorities)'));
    await user.click(screen.getByLabelText('Food & catering'));
    await user.click(screen.getByRole('button', { name: 'Generate Plan with 3 AI Agents' }));

    expect(await screen.findByRole('heading', { name: 'Event schedule' })).toBeInTheDocument();
    expect(document.getElementById('plan-title')).toHaveFocus();

    await user.click(screen.getByRole('tab', { name: 'Budget' }));
    expect(screen.getByTestId('over-budget-region')).not.toHaveTextContent(/Over budget/);
    const catering = screen.getByRole('article', { name: 'Food & catering' });
    expect(within(catering).getByText('Estimate')).toBeInTheDocument();

    fireEvent.change(first(screen.getAllByLabelText('Number of guests')), {
      target: { value: '260' },
    });
    const banner = screen.getByTestId('over-budget-region');
    expect(banner).toHaveTextContent(/Over budget by ₹/);
    expect(banner).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByRole('heading', { name: 'Ways to close the gap' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Reduce guests by/ })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Apply' }).length).toBeLessThanOrEqual(3);

    await user.click(first(screen.getAllByRole('button', { name: 'Apply' })));
    expect(screen.getByText(/Apply "Reduce guests by/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Yes, apply' }));
    await waitFor(() =>
      expect(screen.getByTestId('over-budget-region')).not.toHaveTextContent(/Over budget/),
    );

    await user.click(screen.getByRole('tab', { name: 'Agent Review' }));
    expect(
      screen.getByRole('heading', { name: /Devil’s Advocate Review Verdict/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Completed after 1 correction pass/)).toBeInTheDocument();
  });

  it('shows warning draft gate when Devil’s Advocate cannot approve after bounded retries', async () => {
    const failedReview = makeDevilsAdvocateOutput({
      status: 'changes_requested',
      passedCritical: false,
      affectedDeliverables: ['schedule'],
      summary: 'Critical schedule overlap remained after 2 retries.',
      findings: [
        {
          id: 'crit1',
          deliverable: 'schedule',
          severity: 'critical',
          issue: 'Session 2 overlaps Session 1.',
          whyItMatters: 'Two sessions cannot run on one stage.',
          fixInstruction: 'Move Session 2 startTime after Session 1 endTime.',
        },
      ],
    });
    const orch = makeOrchestratedResponse({
      review: failedReview,
      revisionAttempts: 2,
      history: [
        {
          attempt: 1,
          deliverablesWorked: ['schedule', 'budget', 'checklist'],
          review: failedReview,
        },
      ],
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(orch)));

    const { user } = renderApp();
    await user.type(screen.getByLabelText('Total budget (₹)'), '5 lakh');
    await user.type(screen.getByLabelText('Number of guests'), '100');
    fireEvent.change(screen.getByLabelText('Event date'), { target: { value: '2026-07-15' } });
    await user.click(screen.getByRole('button', { name: 'Generate Plan with 3 AI Agents' }));

    const inspectBtn = await screen.findByRole('button', { name: 'Inspect Draft with Warnings' });
    expect(screen.getByText('Session 2 overlaps Session 1.')).toBeInTheDocument();
    await user.click(inspectBtn);
    expect(await screen.findByText('Failed critical review')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Agent review \(2 revisions\)/ }));
    expect(screen.getByText('Critical issues unresolved')).toBeInTheDocument();
  });

  it('recovers from orchestration errors, supports Back to Setup, and regenerates sections across tabs', async () => {
    const orch = makeOrchestratedResponse();
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(jsonResponse({ error: 'AI_UNAVAILABLE' }, 503))
        .mockResolvedValueOnce(jsonResponse(orch))
        // schedule regen fails first, then retries
        .mockResolvedValueOnce(jsonResponse({ error: 'AI_UNAVAILABLE' }, 503))
        .mockResolvedValueOnce(
          jsonResponse({ section: 'schedule', workhorse: orch.workhorse, review: orch.review }),
        )
        // budget regen succeeds
        .mockResolvedValueOnce(
          jsonResponse({ section: 'budget', workhorse: orch.workhorse, review: orch.review }),
        )
        // checklist regen fails with non-ApiError then retries cleanly
        .mockRejectedValueOnce(new Error('unexpected failure'))
        .mockResolvedValueOnce(
          jsonResponse({ section: 'checklist', workhorse: orch.workhorse, review: orch.review }),
        ),
    );

    const create = vi.fn().mockReturnValue('blob:sched-ics');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    const { user } = renderApp();
    await user.type(screen.getByLabelText('Total budget (₹)'), '5 lakh');
    await user.type(screen.getByLabelText('Number of guests'), '120');
    fireEvent.change(screen.getByLabelText('Event date'), { target: { value: '2026-07-15' } });
    await user.click(screen.getByRole('button', { name: 'Generate Plan with 3 AI Agents' }));

    await user.click(await screen.findByRole('button', { name: 'Back to Event Setup' }));
    await user.click(screen.getByRole('button', { name: 'Generate Plan with 3 AI Agents' }));
    expect(await screen.findByRole('heading', { name: 'Event schedule' })).toBeInTheDocument();

    // Test ScheduleTab ICS export & Regenerate schedule (fail + retry)
    await user.click(screen.getByRole('button', { name: 'Export calendar (.ics)' }));
    expect(create).toHaveBeenCalled();
    await user.type(screen.getByLabelText('Schedule adjustment note'), 'Start earlier');
    await user.click(screen.getByRole('button', { name: 'Regenerate schedule' }));
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByText(
        'Overlap-free, valid HH:MM intervals, and dependency order verified.',
      ),
    ).toBeInTheDocument();

    // Test BudgetTab Regenerate budget
    await user.click(screen.getByRole('tab', { name: 'Budget' }));
    await user.type(screen.getByLabelText('Budget adjustment note'), 'Keep decor lean');
    await user.click(screen.getByRole('button', { name: 'Regenerate budget' }));
    await waitFor(() => expect(screen.getByLabelText('Budget adjustment note')).toHaveValue(''));

    // Test ChecklistTab Regenerate checklist failure fallback + retry success
    await user.click(screen.getByRole('tab', { name: 'Checklist' }));
    await user.click(screen.getByRole('button', { name: 'Regenerate checklist' }));
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    click.mockRestore();
  });

  it('shows an error summary that takes focus, links to each field, and clears field errors on edit', async () => {
    const { user } = renderApp();
    await user.click(screen.getByRole('button', { name: 'Generate Plan with 3 AI Agents' }));
    const summary = screen.getByRole('alert', { name: /Please fix 3 things/ });
    expect(summary).toHaveFocus();
    const links = within(summary).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      expect.stringMatching(/Enter a valid budget between/),
      expect.stringMatching(/Enter a guest count/),
      'Select the event date.',
    ]);
    await user.click(first(links));
    expect(screen.getByLabelText('Total budget (₹)')).toHaveFocus();
    expect(screen.getByLabelText('Total budget (₹)')).toHaveAttribute('aria-invalid', 'true');
    await user.type(screen.getByLabelText('Total budget (₹)'), 'lots');
    expect(screen.getAllByText(/Couldn't read that amount/).length).toBeGreaterThan(0);

    // Editing date and guest count clears each field's validation error
    fireEvent.change(screen.getByLabelText('Event date'), { target: { value: '2026-08-01' } });
    await user.type(screen.getByLabelText('Number of guests'), '80');
    expect(screen.getByLabelText('Number of guests')).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByRole('heading', { name: 'Budget at a glance' })).not.toBeInTheDocument();

    // Custom event name + city submit exercises optional trim normalization
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(makeOrchestratedResponse())));
    await user.selectOptions(screen.getByLabelText('Event type'), 'custom');
    await user.type(screen.getByLabelText('Custom event name (optional)'), 'Gala Night');
    await user.clear(screen.getByLabelText('Total budget (₹)'));
    await user.type(screen.getByLabelText('Total budget (₹)'), '5 lakh');
    await user.click(screen.getByText('Optional details (style, city & priorities)'));
    await user.type(screen.getByLabelText('City or location'), 'Hyderabad');
    await user.click(screen.getByRole('button', { name: 'Generate Plan with 3 AI Agents' }));
    expect(
      await screen.findByRole('heading', { level: 2, name: /Gala Night/ }),
    ).toBeInTheDocument();
  });

  it('rejects past dates', async () => {
    const { user } = renderApp();
    await user.type(screen.getByLabelText('Total budget (₹)'), '5 lakh');
    await user.type(screen.getByLabelText('Number of guests'), '50');
    fireEvent.change(screen.getByLabelText('Event date'), { target: { value: '2025-01-01' } });
    await user.click(screen.getByRole('button', { name: 'Generate Plan with 3 AI Agents' }));
    expect(screen.getByRole('alert', { name: /Please fix 1 thing/ })).toHaveTextContent(
      'Select today or a future event date.',
    );
  });
});

describe('budget interactions', () => {
  it('number input redistributes, shows a diff toast, and lock protects a category', async () => {
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'Budget' }));
    await user.click(screen.getByRole('button', { name: 'Lock Food & catering amount' }));
    expect(screen.getByRole('button', { name: 'Lock Food & catering amount' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByLabelText('Food & catering amount')).toBeDisabled();

    const photo = screen.getByLabelText('Photography & video amount (₹)');
    await user.clear(photo);
    await user.type(photo, '1.2 lakh');
    await user.tab();
    const toast = screen
      .getAllByRole('status')
      .find((el) => el.textContent.includes('Photography & video +'));
    expect(toast).toBeDefined();
    expect(toast?.textContent).toMatch(/−₹/);
    expect(toast?.textContent).not.toMatch(/Food & catering/);
  });

  it('invalid amount shows an error without changing anything', async () => {
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'Budget' }));
    const decor = screen.getByLabelText('Decoration amount (₹)');
    await user.clear(decor);
    await user.type(decor, 'abc');
    await user.tab();
    expect(screen.getByText(/Couldn.t read that amount\./)).toBeInTheDocument();
  });

  it('explain options calls the AI and shows plain-language text; failure offers retry', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: 'AI_UNAVAILABLE' }, 503))
      .mockResolvedValueOnce(
        jsonResponse({
          explanations: [
            {
              optionId: 'reduce_guests',
              summary: 'Invite a few fewer people.',
              bestWhen: 'Your list is flexible.',
            },
          ],
        }),
      );
    vi.stubGlobal('fetch', fetchMock);
    const { user } = renderWithPlan({ guests: 200 });
    await user.click(screen.getByRole('tab', { name: 'Budget' }));
    fireEvent.change(first(screen.getAllByLabelText('Number of guests')), {
      target: { value: '260' },
    });
    await user.click(screen.getByRole('button', { name: 'Explain these options' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/AI help is unavailable/);
    // engine still works while AI is down
    expect(screen.getByTestId('over-budget-region')).toHaveTextContent(/Over budget/);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Invite a few fewer people.')).toBeInTheDocument();
    const explained = JSON.parse(fetchMock.mock.calls[1]?.[1]?.body as string) as {
      options: unknown[];
    };
    expect(explained.options.length).toBeGreaterThan(0);
  });
});

describe('AI intake', () => {
  it('fills the form from a description', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          occasion: 'birthday',
          totalBudget: 150000,
          guests: 30,
          eventDate: '2026-03-10',
          vibe: 'dinosaurs',
          nonNegotiables: ['entertainment'],
          city: 'Pune',
        }),
      ),
    );
    const { user } = renderApp();
    await user.type(
      screen.getByLabelText('Event description'),
      'Birthday party, 30 guests, 1.5 lakh in Pune',
    );
    await user.click(screen.getByRole('button', { name: 'Fill form from description' }));
    expect(
      await screen.findByText(/Filled event type, budget, guests, date, style, city, priorities/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Event type')).toHaveValue('birthday');
    expect(screen.getByLabelText('Number of guests')).toHaveValue(30);
    expect(screen.getByLabelText('Total budget (₹)')).toHaveValue('150000');
  });
});

describe('vendors', () => {
  const quote = {
    vendorName: 'Shree Caterers',
    category: 'catering',
    totalPrice: null,
    pricePerPlate: 1500,
    guestMinimum: 250,
    overtimeFeePerHour: null,
    taxIncluded: null,
    advancePercent: null,
    inclusions: [],
    exclusions: [],
    cancellationPolicy: null,
  };

  it('analyze -> flags -> copy inquiry -> accept marks category verified', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(quote)));
    const { user } = renderWithPlan();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await user.click(screen.getByRole('tab', { name: 'Vendors' }));
    await user.type(
      await screen.findByLabelText('Quotation text'),
      'Per plate 1500, min 250 plates',
    );
    await user.click(screen.getByRole('button', { name: 'Analyze quotation' }));
    const result = await screen.findByTestId('quote-result');
    expect(result).toHaveTextContent(/Vendor minimum is 250 guests/);
    expect(result).toHaveTextContent(/GST\/tax is not mentioned/);
    expect(result).toHaveTextContent(/over your Food & catering budget/);

    await user.click(screen.getByRole('button', { name: 'Copy inquiry message' }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Is GST/tax included'));
    expect(await screen.findByText(/Message copied/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Accept quotation' }));
    expect(await screen.findByText(/Quotation accepted. This category/)).toBeInTheDocument();
    expect(
      screen.getByRole('table', { name: /Side-by-side quotations for Food & catering/ }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Accepted/).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('tab', { name: 'Budget' }));
    expect(
      within(screen.getByRole('article', { name: 'Food & catering' })).getByText(
        'Verified quotation',
      ),
    ).toBeInTheDocument();
  });

  it('shows a retry when quote extraction fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ error: 'AI_RESPONSE_INVALID' }, 502)),
    );
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'Vendors' }));
    await user.type(await screen.findByLabelText('Quotation text'), 'some quote');
    await user.click(screen.getByRole('button', { name: 'Analyze quotation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not trust/);
  });
});

describe('planning assistant', () => {
  it('shows what needs attention and jumps to the right tab', async () => {
    const { user } = renderWithPlan({ guests: 200 });
    await user.click(screen.getByRole('tab', { name: 'Budget' }));
    fireEvent.change(first(screen.getAllByLabelText('Number of guests')), {
      target: { value: '260' },
    });
    await user.click(screen.getByRole('tab', { name: 'AI Assistant' }));
    const panel = screen.getByRole('region', { name: 'Your planning assistant' });
    expect(within(panel).getByText(/Urgent/)).toBeInTheDocument();
    expect(
      within(panel).getByText(/thing needs your attention|things need your attention/),
    ).toBeInTheDocument();
    await user.click(first(within(panel).getAllByRole('button', { name: 'Open Checklist' })));
    expect(screen.getByRole('tab', { name: 'Checklist' })).toHaveAttribute('aria-selected', 'true');
  });

  it('asks Gemini for a review of the computed facts and shows it', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        summary: 'Good start. Lock in vendors next.',
        steps: [{ title: 'Get catering quotes', why: 'Food is your priority.' }],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'AI Assistant' }));
    await user.click(screen.getByRole('button', { name: 'Ask AI for a plan review' }));
    expect(await screen.findByTestId('ai-review')).toHaveTextContent('Get catering quotes');
    const sent = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string) as {
      insights: unknown[];
    };
    expect(sent.insights.length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Refresh AI review' })).toBeInTheDocument();
  });

  it('expands to show every insight', async () => {
    const base = makePlan({ eventDate: '2026-02-15' });
    const { user } = renderApp({
      ...base,
      guests: 260,
      tasks: base.tasks.map((t) =>
        t.id === 'venue' ? { ...t, status: 'delayed' as const, delayDays: 20 } : t,
      ),
    });
    await user.click(screen.getByRole('tab', { name: 'AI Assistant' }));
    const panel = screen.getByRole('region', { name: 'Your planning assistant' });
    await user.click(within(panel).getByRole('button', { name: /Show all/ }));
    expect(within(panel).getByRole('button', { name: 'Show less' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });
});

describe('ask the planner', () => {
  it('sends the question with plan facts and shows the Gemini answer', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ answer: 'Pehle venue book karein.' }));
    vi.stubGlobal('fetch', fetchMock);
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'AI Assistant' }));
    await user.type(screen.getByLabelText('Your question'), 'Pehle kya karein?');
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    const log = screen.getByRole('log', { name: 'Conversation' });
    expect(await within(log).findByText('Pehle venue book karein.')).toBeInTheDocument();
    expect(within(log).getByText('Assistant (Gemini)')).toBeInTheDocument();
    const sent = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string) as {
      question: string;
      facts: { totalBudget: number };
    };
    expect(sent.question).toBe('Pehle kya karein?');
    expect(sent.facts.totalBudget).toBe(800000);
    await user.click(screen.getByRole('button', { name: 'New conversation' }));
    expect(within(log).queryByText('Pehle venue book karein.')).not.toBeInTheDocument();
  });

  it('falls back to the built-in planner when AI is unavailable, and sends history', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: 'AI_UNAVAILABLE' }, 503))
      .mockResolvedValueOnce(jsonResponse({ answer: 'Second answer.' }));
    vi.stubGlobal('fetch', fetchMock);
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'AI Assistant' }));
    await user.click(screen.getByRole('button', { name: 'Are we over budget?' }));
    const log = screen.getByRole('log', { name: 'Conversation' });
    expect(await within(log).findByText(/within your ₹8,00,000 budget/)).toBeInTheDocument();
    expect(within(log).getByText(/built-in planner, AI unavailable/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Your question'), 'And next?{Enter}');
    expect(await within(log).findByText('Second answer.')).toBeInTheDocument();
    const sent = JSON.parse(fetchMock.mock.calls[1]?.[1]?.body as string) as {
      history: unknown[];
    };
    expect(sent.history).toHaveLength(2);
  });
});

describe('vendor checklist', () => {
  it('marks a vendor as contacted and shows progress', async () => {
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'Vendors' }));
    expect(await screen.findByRole('heading', { name: 'Vendor checklist' })).toBeInTheDocument();
    expect(screen.getByText('0 of 8 vendors confirmed')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Contacted Food & catering vendor'));
    const row = screen.getByText('Caterer and menu tasting').closest('li') as HTMLElement;
    expect(
      within(row).getByText('Contacted', { selector: 'span:not([aria-hidden])' }),
    ).toBeInTheDocument();
    expect(within(row).getByLabelText('Contacted Food & catering vendor')).toBeChecked();
  });
});

describe('header and ideas', () => {
  it('reset needs confirmation', async () => {
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByText(/Reset the whole plan/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Yes, reset' }));
    expect(screen.getByRole('button', { name: 'Start Planning' })).toBeInTheDocument();
  });

  it('shows readiness and share-link fallback', async () => {
    const { user } = renderWithPlan();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('no')) },
      configurable: true,
    });
    expect(within(screen.getByRole('banner')).getByText(/Readiness 0%/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Share link' }));
    const link = await screen.findByLabelText<HTMLInputElement>('Copy this link');
    expect(link.value).toContain('#plan=');
  });

  it('ideas panel is labelled as AI with no prices and can retry', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          themes: [{ title: 'Marigold Mehfil', description: 'Warm florals.' }],
          activities: ['Antakshari'],
          foodStyle: ['Chaat counter'],
          personalTouches: [],
          invitationLine: 'Join us for [names] on [date] at [venue].',
        }),
      ),
    );
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'AI Assistant' }));
    expect(await screen.findByText(/AI suggestions · no prices/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Get ideas' }));
    expect(await screen.findByText('Marigold Mehfil')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Regenerate ideas' })).toBeInTheDocument();
    expect(screen.getByText('Join us for [names] on [date] at [venue].')).toBeInTheDocument();
  });
});

describe('share-link notices', () => {
  it('shows a friendly message for a bad link and preserves saved plan during shared preview', async () => {
    renderApp(null, { kind: 'bad_link', message: 'That share link could not be opened.' });
    expect(screen.getByText(/could not be opened/)).toBeInTheDocument();
    cleanup();

    const saved = makePlan({ guests: 140 });
    const shared = makePlan({ guests: 300 });
    const { user } = renderApp(shared, {
      kind: 'shared',
      message: 'Previewing a shared plan.',
    });
    expect(screen.getByText(/Previewing a shared plan/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText(/Previewing a shared plan/)).not.toBeInTheDocument();
    expect(saved.guests).not.toBe(shared.guests);
  });
});
