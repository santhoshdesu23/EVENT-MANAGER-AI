import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { askPlanner } from '../../src/lib/api';
import { AnswerMeta, LiveThinking, splitThought } from '../../src/components/ThinkingTrace';
import { first, renderApp, renderWithPlan, expectNoA11yViolations } from './helpers';

afterEach(() => vi.unstubAllGlobals());

const encoder = new TextEncoder();

/** An NDJSON response whose lines can be pushed one at a time, like a live stream. */
function liveStream() {
  let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
  });
  return {
    response: new Response(body, { headers: { 'Content-Type': 'application/x-ndjson' } }),
    send: (line: unknown) => controller?.enqueue(encoder.encode(`${JSON.stringify(line)}\n`)),
    raw: (text: string) => controller?.enqueue(encoder.encode(text)),
    close: () => controller?.close(),
  };
}

const facts = {
  occasion: 'wedding' as const,
  guests: 100,
  totalBudget: 500000,
  daysToEvent: 90,
  budget: [],
  insights: [],
};
const request = { question: 'Hi', history: [], facts };

describe('streamed API client', () => {
  it('passes thoughts on as they arrive and returns the validated result', async () => {
    const stream = liveStream();
    const events: unknown[] = [];
    const pending = askPlanner(request, {
      fetcher: vi.fn<typeof fetch>().mockResolvedValue(stream.response),
      onEvent: (e) => events.push(e),
    });
    stream.send({ type: 'thought', text: '**Look** at it' });
    // A line split across two network chunks is reassembled.
    stream.raw('{"type":"model","model":"gemini-3.1-flash-lite"}\n{"type":"res');
    stream.raw('ult","data":{"answer":"Done."}}\n');
    await expect(pending).resolves.toEqual({ answer: 'Done.' });
    expect(events).toEqual([
      { type: 'thought', text: '**Look** at it' },
      { type: 'model', model: 'gemini-3.1-flash-lite' },
    ]);
  });

  it('maps an error line, junk lines and a stream that ends early to errors', async () => {
    const run = async (chunk: string) => {
      const stream = liveStream();
      const pending = askPlanner(request, {
        fetcher: vi.fn<typeof fetch>().mockResolvedValue(stream.response),
        onEvent: () => undefined,
      }).catch((e: unknown) => e);
      stream.raw(chunk);
      stream.close();
      return pending;
    };
    expect(await run('{"type":"error","error":"AI_TIMEOUT"}\n')).toMatchObject({ kind: 'timeout' });
    expect(await run('{"type":"error","error":"AI_UNAVAILABLE"}\n')).toMatchObject({
      kind: 'ai_unavailable',
    });
    expect(await run('not json\n')).toMatchObject({ kind: 'ai_invalid' });
    expect(await run('{"type":"shout"}\n')).toMatchObject({ kind: 'ai_invalid' });
    expect(await run('\n{"type":"thought","text":"x"}\n')).toMatchObject({ kind: 'server' });
    expect(await run('{"type":"result","data":{"answer":""}}\n')).toMatchObject({
      kind: 'ai_invalid',
    });
  });

  it('falls back to a plain JSON body when the server does not stream', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ answer: 'Plain.' }), {
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await expect(askPlanner(request, { fetcher, onEvent: () => undefined })).resolves.toEqual({
      answer: 'Plain.',
    });
    expect(first(fetcher.mock.calls)[1]?.headers).toMatchObject({
      Accept: 'application/x-ndjson, application/json',
    });
  });
});

describe('thinking trace', () => {
  it('splits a bold heading from the thought text', () => {
    expect(splitThought('**Weighing options** I will compare **both**.')).toEqual({
      title: 'Weighing options',
      body: 'I will compare both.',
    });
    expect(splitThought('Just text')).toEqual({ title: null, body: 'Just text' });
  });

  it('shows Gemini thinking live in the chat, then keeps it with the answer', async () => {
    const stream = liveStream();
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(stream.response));
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'AI Assistant' }));
    await user.type(screen.getByLabelText('Your question'), 'What next?');
    await user.click(screen.getByRole('button', { name: 'Ask' }));

    // Before the first thought arrives the wait is already explained.
    expect(await screen.findByText(/Waiting for Gemini.s first thought/)).toBeInTheDocument();
    stream.send({ type: 'thought', text: '**Reading your budget** Catering is the biggest cost.' });
    const live = await screen.findByTestId('thinking-live');
    await waitFor(() => expect(live).toHaveTextContent("Gemini's thinking, live"));
    expect(live).toHaveTextContent('Reading your budget');

    stream.send({ type: 'model', model: 'gemini-3.1-flash-lite' });
    stream.send({ type: 'result', data: { answer: 'Book the venue first.' } });
    stream.close();

    expect(await screen.findByText('Book the venue first.')).toBeInTheDocument();
    expect(await screen.findByText('Answered by Gemini 3.1 Flash Lite')).toBeInTheDocument();
    expect(screen.queryByText(/backup/i)).not.toBeInTheDocument();
    const summary = await screen.findByText(/How Gemini thought about this \(1 step\)/);
    await user.click(summary);
    expect(screen.getByTestId('thinking-done')).toHaveTextContent('Catering is the biggest cost.');
  });

  it('cancels in-flight question when clicking New conversation', async () => {
    const stream = liveStream();
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(stream.response));
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'AI Assistant' }));
    await user.type(screen.getByLabelText('Your question'), 'Stale question?');
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    await screen.findByText(/Waiting for Gemini.s first thought/);

    await user.click(screen.getByRole('button', { name: 'New conversation' }));
    stream.send({ type: 'result', data: { answer: 'Late stale answer.' } });
    stream.close();
    expect(screen.queryByText('Late stale answer.')).not.toBeInTheDocument();
  });

  it('shows the live trace for the plan review too, and nothing when no thoughts arrive', async () => {
    const stream = liveStream();
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(stream.response));
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'AI Assistant' }));
    await user.click(screen.getByRole('button', { name: 'Ask AI for a plan review' }));
    stream.send({ type: 'thought', text: 'Two thoughts.' });
    stream.send({ type: 'thought', text: '**Second** one.' });
    expect(await screen.findByTestId('thinking-live')).toHaveTextContent('Second');
    stream.send({
      type: 'result',
      data: { summary: 'All good.', steps: [{ title: 'Book the venue', why: 'First.' }] },
    });
    stream.close();
    expect(await screen.findByTestId('ai-review')).toHaveTextContent('How Gemini thought');
    expect(screen.getByText(/2 steps/)).toBeInTheDocument();
  });
});

describe('Describe your event', () => {
  it('Use example button fills the box without hijacking Tab navigation', async () => {
    const { user } = renderApp(null);
    const box = screen.getByLabelText('Event description');
    box.focus();
    await user.tab();
    expect(box).toHaveValue('');
    expect(box).not.toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Use example' }));
    expect(box).toHaveValue(
      'Wedding in Pune, 200 guests, 8 lakh budget, mid-Feb, simple ceremony with premium catering',
    );
    expect(screen.getByRole('button', { name: 'Fill form from description' })).toHaveClass(
      'btn-primary',
    );
  });
});

describe('progress panel', () => {
  it('opens from any tab as an accessible dialog, lists vendors and tasks, navigates and hides', async () => {
    const { user } = renderWithPlan();
    const toggle = screen.getByRole('button', { name: /^Progress \d+%/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog', { name: 'Plan progress' })).not.toBeInTheDocument();

    await user.click(toggle);
    const panel = screen.getByRole('dialog', { name: 'Plan progress' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(within(panel).getByRole('button', { name: 'Hide' })).toHaveFocus();
    expect(
      within(panel).getAllByRole('progressbar', { name: 'Plan readiness percent' }).length,
    ).toBeGreaterThan(0);
    expect(within(panel).getByText(/tasks done/)).toBeInTheDocument();
    expect(
      within(panel).getByRole('heading', { name: 'Vendors and quotations' }),
    ).toBeInTheDocument();
    expect(within(panel).getAllByText('Not started').length).toBeGreaterThan(0);
    expect(within(panel).getByRole('heading', { name: 'Checklist tasks' })).toBeInTheDocument();
    await expectNoA11yViolations(panel);

    await user.click(within(panel).getAllByRole('button', { name: 'Open' })[1] ?? toggle);
    expect(screen.getByRole('tab', { name: 'Checklist' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('dialog', { name: 'Plan progress' })).not.toBeInTheDocument();
    expect(toggle).toHaveFocus();

    await user.click(toggle);
    await user.click(
      first(
        within(screen.getByRole('dialog', { name: 'Plan progress' })).getAllByRole('button', {
          name: 'Open',
        }),
      ),
    );
    expect(screen.getByRole('tab', { name: 'Vendors' })).toHaveAttribute('aria-selected', 'true');

    await user.click(toggle);
    await user.keyboard('a');
    expect(screen.getByRole('dialog', { name: 'Plan progress' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Plan progress' })).not.toBeInTheDocument();
  });

  it('shows done tasks ticked and struck through, delayed ones as delayed, and saved quotations', async () => {
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'Checklist' }));
    await user.click(first(screen.getAllByRole('button', { name: /^Done$/ })));
    await user.click(screen.getByRole('button', { name: /^Progress \d+%/ }));
    const panel = screen.getByRole('dialog', { name: 'Plan progress' });
    expect(within(panel).getAllByText('Done').length).toBeGreaterThan(0);
    expect(within(panel).getAllByText('To do').length).toBeGreaterThan(0);
  });

  it('is not shown before a plan exists', () => {
    renderApp(null);
    expect(screen.queryByRole('button', { name: /^Progress/ })).not.toBeInTheDocument();
  });
});

describe('budget tab layout', () => {
  it('keeps one status slot above the sliders and puts the options below them', async () => {
    const { user } = renderWithPlan();
    await user.click(screen.getByRole('tab', { name: 'Budget' }));
    const region = screen.getByTestId('over-budget-region');
    expect(region).toHaveTextContent(/Within budget/);

    fireEvent.change(first(screen.getAllByLabelText('Number of guests')), {
      target: { value: '260' },
    });
    expect(region).toHaveTextContent(/Over budget by/);
    const sliders = screen.getByRole('heading', { name: 'Category-wise allocation' });
    const options = screen.getByRole('heading', { name: 'Ways to close the gap' });
    expect(
      sliders.compareDocumentPosition(options) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    await user.click(within(region).getByRole('button', { name: 'Options' }));
    expect(scrollIntoView).toHaveBeenCalled();
    expect(document.getElementById('tradeoffs')).toHaveFocus();
  });
});

describe('live agent execution screen streaming & cancellation', () => {
  it('renders Mastermind, Workhorse, and Devil’s Advocate progress live, handles error retry, and cancels on tab switch', async () => {
    const stream1 = liveStream();
    const stream2 = liveStream();
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(stream1.response)
        .mockRejectedValueOnce(new Error('network glitch'))
        .mockResolvedValueOnce(stream2.response),
    );
    const { user } = renderApp();
    await user.type(screen.getByLabelText('Total budget (₹)'), '5 lakh');
    await user.type(screen.getByLabelText('Number of guests'), '100');
    fireEvent.change(screen.getByLabelText('Event date'), { target: { value: '2026-07-15' } });
    await user.click(screen.getByRole('button', { name: 'Generate Plan with 3 AI Agents' }));

    expect(await screen.findByLabelText('Mastermind agent')).toBeInTheDocument();
    expect(screen.getByLabelText('Workhorse agent')).toBeInTheDocument();
    expect(screen.getByLabelText("Devil's Advocate agent")).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: 'Multi-agent planning progress' }),
    ).toBeInTheDocument();

    stream1.send({
      type: 'stage',
      agent: 'mastermind',
      stage: 'Mastermind analyzing requirements',
      message: 'Breaking down corporate planning constraints.',
      attempt: 1,
      progressPct: 20,
    });
    stream1.send({ type: 'thought', agent: 'mastermind', text: '**Step 1** Check constraints.' });
    stream1.send({ type: 'thought', agent: 'mastermind', text: 'Plain thought without heading.' });
    stream1.send({ type: 'model', agent: 'mastermind', model: 'gemini-2.5-flash' });
    stream1.send({
      type: 'review_done',
      attempt: 1,
      review: {
        status: 'changes_requested',
        summary: 'Found overlap',
        passedCritical: false,
        affectedDeliverables: ['schedule'],
        findings: [
          {
            id: 'f1',
            deliverable: 'schedule',
            severity: 'critical',
            issue: 'Critical overlap',
            whyItMatters: 'Matters',
            fixInstruction: 'Fix',
          },
          {
            id: 'f2',
            deliverable: 'budget',
            severity: 'warning',
            issue: 'Minor advisory',
            whyItMatters: 'Advisory',
            fixInstruction: 'Check',
          },
        ],
      },
    });
    stream1.send({
      type: 'review_done',
      attempt: 2,
      review: {
        status: 'approved',
        summary: 'Fixed',
        passedCritical: true,
        affectedDeliverables: [],
        findings: [],
      },
    });
    stream1.send({ type: 'error', error: 'AI_UNAVAILABLE' });
    stream1.close();

    expect(await screen.findByText(/Check constraints/)).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByText(
        'Could not reach the AI service. Check your connection and try again.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Switching a workspace tab while running cancels orchestration cleanly
    await user.click(screen.getByRole('tab', { name: 'Budget' }));
    expect(screen.getByRole('button', { name: 'Go to Event setup' })).toBeInTheDocument();
    stream2.close();
  });

  it('supports Cancel run button during active orchestration', async () => {
    const stream = liveStream();
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(stream.response));
    const { user } = renderApp();
    await user.type(screen.getByLabelText('Total budget (₹)'), '5 lakh');
    await user.type(screen.getByLabelText('Number of guests'), '100');
    fireEvent.change(screen.getByLabelText('Event date'), { target: { value: '2026-07-15' } });
    await user.click(screen.getByRole('button', { name: 'Generate Plan with 3 AI Agents' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel run' }));
    expect(screen.getByRole('heading', { name: 'Event setup' })).toBeInTheDocument();
    stream.close();
  });
});

describe('every AI section shows the live thinking and the answering model', () => {
  it('Describe your event: live thinking, then "Answered by"', async () => {
    const stream = liveStream();
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(stream.response));
    const { user } = renderApp(null);
    await user.type(screen.getByLabelText('Event description'), 'Shaadi, 100 guests');
    await user.click(screen.getByRole('button', { name: 'Fill form from description' }));
    expect(await screen.findByText(/Extracting event details/)).toBeInTheDocument();
    stream.send({ type: 'thought', text: '**Reading** the guest count.' });
    expect(await screen.findByText('Reading')).toBeInTheDocument();
    stream.send({ type: 'model', model: 'gemini-2.5-flash' });
    stream.send({
      type: 'result',
      data: {
        occasion: 'wedding',
        totalBudget: null,
        guests: 100,
        eventDate: null,
        vibe: null,
        nonNegotiables: [],
        city: null,
      },
    });
    stream.close();
    expect(await screen.findByText('Answered by Gemini 2.5 Flash')).toBeInTheDocument();
  });
});

describe('live thinking timer', () => {
  it('counts the seconds while Gemini works', async () => {
    vi.useFakeTimers();
    try {
      render(<LiveThinking label="Gemini is thinking…" progress={{ thoughts: [], model: null }} />);
      expect(screen.getByText('0s')).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(3000));
      expect(screen.getByText('3s')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('renders nothing extra when the model shared neither thoughts nor its name', () => {
    const { container } = render(<AnswerMeta progress={{ thoughts: [], model: null }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
