import { describe, expect, it, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { regeneratePlanSection } from '../../src/agents/regenerate';
import { useOrchestration } from '../../src/agents/useOrchestration';
import * as api from '../../src/lib/api';
import {
  ApiError,
  explainTradeoffs,
  extractQuote,
  orchestratePlanApi,
  parseIntake,
  regenerateSectionApi,
  suggestIdeas,
} from '../../src/lib/api';
import { formatDate, signedINR, describeChanges } from '../../src/lib/format';
import { newId } from '../../src/lib/id';
import { todayISO } from '../../src/lib/today';
import { makeOrchestrateRequest, makePlan, TODAY } from '../helpers';
import { jsonResponse, makeOrchestratedResponse, ndjsonResponse } from './helpers';

const intake = {
  occasion: null,
  totalBudget: null,
  guests: null,
  eventDate: null,
  vibe: null,
  nonNegotiables: [],
  city: null,
};

describe('api client', () => {
  it('posts JSON and validates the response', async () => {
    const f = vi.fn().mockResolvedValue(jsonResponse(intake));
    await expect(parseIntake('hello', { fetcher: f })).resolves.toEqual(intake);
    expect(f).toHaveBeenCalledWith(
      '/api/parse-intake',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it.each([
    [429, {}, 'rate_limited'],
    [413, {}, 'too_large'],
    [400, {}, 'invalid_input'],
    [415, {}, 'invalid_input'],
    [504, {}, 'timeout'],
    [503, { error: 'AI_UNAVAILABLE' }, 'ai_unavailable'],
    [502, { error: 'AI_RESPONSE_INVALID' }, 'ai_invalid'],
    [500, {}, 'server'],
  ])('maps HTTP %i to %s', async (status, body, kind) => {
    const f = vi.fn().mockResolvedValue(jsonResponse(body, status));
    await expect(parseIntake('x', { fetcher: f })).rejects.toMatchObject({ kind });
  });

  it('maps network failure, bad JSON and bad shapes', async () => {
    await expect(
      parseIntake('x', { fetcher: vi.fn().mockRejectedValue(new TypeError('offline')) }),
    ).rejects.toMatchObject({ kind: 'network' });
    await expect(
      parseIntake('x', {
        fetcher: vi.fn().mockResolvedValue(new Response('not json', { status: 200 })),
      }),
    ).rejects.toMatchObject({ kind: 'ai_invalid' });
    await expect(
      parseIntake('x', { fetcher: vi.fn().mockResolvedValue(jsonResponse({ occasion: 'rave' })) }),
    ).rejects.toMatchObject({ kind: 'ai_invalid' });
    await expect(
      parseIntake('x', {
        fetcher: vi.fn().mockResolvedValue(new Response('<html>', { status: 500 })),
      }),
    ).rejects.toMatchObject({ kind: 'server' });
  });

  it('times out slow requests', async () => {
    vi.useFakeTimers();
    const f = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );
    const pending = parseIntake('x', { fetcher: f as unknown as typeof fetch }).catch(
      (e: unknown) => e,
    );
    await vi.advanceTimersByTimeAsync(40_001);
    expect(await pending).toMatchObject({ kind: 'timeout' });
    vi.useRealTimers();
  });

  it('a caller can cancel a request; cancelling is not reported as a timeout', async () => {
    const f = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );
    const controller = new AbortController();
    const pending = parseIntake('x', {
      fetcher: f as unknown as typeof fetch,
      signal: controller.signal,
    }).catch((e: unknown) => e);
    controller.abort();
    expect(await pending).toMatchObject({ kind: 'cancelled' });
    const already = new AbortController();
    already.abort();
    await expect(
      parseIntake('x', { fetcher: f as unknown as typeof fetch, signal: already.signal }),
    ).rejects.toMatchObject({ kind: 'cancelled' });
  });

  it('has friendly messages and wraps the other endpoints', async () => {
    expect(new ApiError('network').message).toMatch(/connection/);
    const quote = {
      vendorName: null,
      category: 'misc',
      totalPrice: null,
      pricePerPlate: null,
      guestMinimum: null,
      overtimeFeePerHour: null,
      taxIncluded: null,
      advancePercent: null,
      inclusions: [],
      exclusions: [],
      cancellationPolicy: null,
    };
    await expect(
      extractQuote('q', 'misc', { fetcher: vi.fn().mockResolvedValue(jsonResponse(quote)) }),
    ).resolves.toEqual(quote);
    await expect(
      explainTradeoffs(
        {
          occasion: 'wedding',
          guests: 1,
          totalBudget: 1,
          overBy: 1,
          priorities: [],
          options: [{ id: 'a', title: 't', coversRupees: 1, summary: 's' }],
        },
        { fetcher: vi.fn().mockResolvedValue(jsonResponse({ explanations: [] })) },
      ),
    ).resolves.toEqual({ explanations: [] });
    const ideas = {
      themes: [{ title: 't', description: 'd' }],
      activities: ['a'],
      foodStyle: ['f'],
      personalTouches: [],
      invitationLine: 'Join us for [names] on [date] at [venue].',
    };
    await expect(
      suggestIdeas(
        { occasion: 'wedding', vibe: '', guests: 1, budgetTier: 'modest', nonNegotiables: [] },
        { fetcher: vi.fn().mockResolvedValue(jsonResponse(ideas)) },
      ),
    ).resolves.toEqual(ideas);

    const orch = makeOrchestratedResponse();
    const seen: string[] = [];
    await expect(
      orchestratePlanApi(makeOrchestrateRequest(), {
        fetcher: vi.fn().mockResolvedValue(
          ndjsonResponse([
            {
              type: 'stage',
              agent: 'mastermind',
              stage: 'Mastermind planning',
              message: 'Analyzing event inputs.',
              attempt: 1,
              progressPct: 15,
            },
            { type: 'mastermind_done', data: orch.mastermind },
            { type: 'result', data: orch },
          ]),
        ),
        onEvent: (ev) => seen.push(ev.type),
      }),
    ).resolves.toEqual(orch);
    expect(seen).toEqual(['stage', 'mastermind_done']);

    const regen = {
      section: 'budget' as const,
      workhorse: orch.workhorse,
      review: orch.review,
    };
    await expect(
      regenerateSectionApi(
        {
          request: makeOrchestrateRequest(),
          section: 'budget',
          mastermind: orch.mastermind,
          current: orch.workhorse,
        },
        { fetcher: vi.fn().mockResolvedValue(jsonResponse(regen)) },
      ),
    ).resolves.toEqual(regen);

    await expect(
      orchestratePlanApi(makeOrchestrateRequest(), {
        fetcher: vi
          .fn()
          .mockResolvedValue(ndjsonResponse([{ type: 'error', error: 'AI_UNAVAILABLE' }])),
        onEvent: () => undefined,
      }),
    ).rejects.toMatchObject({ kind: 'ai_unavailable' });

    const plan = {
      ...makePlan({ customEventName: 'Gala', city: 'Jaipur' }, 'custom'),
      agentSummary: {
        planningStrategy: 'Strategy',
        constraints: ['Cap'],
        validationCriteria: ['Sum'],
        reviewStatus: 'approved' as const,
        revisionAttempts: 0,
        summary: 'OK',
        findings: [],
      },
    };
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          jsonResponse({
            section: 'schedule',
            workhorse: orch.workhorse,
            review: { ...orch.review, status: 'approved_with_warnings' },
          }),
        )
        .mockResolvedValueOnce(
          jsonResponse({
            section: 'budget',
            workhorse: orch.workhorse,
            review: orch.review,
          }),
        )
        .mockResolvedValueOnce(
          jsonResponse({
            section: 'checklist',
            workhorse: orch.workhorse,
            review: { ...orch.review, passedCritical: false, status: 'changes_requested' },
          }),
        ),
    );
    try {
      const s = await regeneratePlanSection(
        {
          ...plan,
          schedule: [],
          activeCategories: ['venue', 'catering'],
          tasks: plan.tasks.map((t) => ({
            ...t,
            responsibleRole: undefined,
            assignee: 'Team',
            description: undefined,
            deadline: undefined,
          })),
          allocationNotes: [],
        },
        'schedule',
        TODAY,
        'Shift later',
      );
      expect(s.schedule).toHaveLength(3);
      const b = await regeneratePlanSection(
        {
          ...plan,
          guests: 0,
          priorities: ['catering', 'contingency'],
          allocation: {
            venue: 0,
            catering: 400000,
            decor: 0,
            photography: 0,
            entertainment: 0,
            invitations: 0,
            transportation: 0,
            logistics: 0,
            misc: 0,
            contingency: 100000,
          },
          tasks: plan.tasks.map((t) => ({
            ...t,
            responsibleRole: undefined,
            assignee: undefined,
            description: undefined,
          })),
          agentSummary: undefined,
        },
        'budget',
        TODAY,
      );
      expect(b.locked).toEqual([]);
      const c = await regeneratePlanSection(plan, 'checklist', TODAY);
      expect(c.tasks).toHaveLength(4);
      expect(c.agentSummary?.reviewStatus).toBe('failed_critical');
    } finally {
      vi.unstubAllGlobals();
    }

    // Stream edge cases: partial chunk at EOF without trailing newline & response with null body
    await expect(
      api.orchestratePlanApi(makeOrchestrateRequest(), {
        fetcher: vi.fn().mockResolvedValue(
          new Response(
            '{"type":"stage","agent":"mastermind","stage":"s","message":"m","attempt":1,"progressPct":10}',
            {
              status: 200,
              headers: { 'Content-Type': 'application/x-ndjson' },
            },
          ),
        ),
        onEvent: () => undefined,
      }),
    ).rejects.toMatchObject({ kind: 'server' });

    const nullBodyRes = new Response(null, {
      status: 500,
      headers: { 'Content-Type': 'application/x-ndjson' },
    });
    await expect(
      api.orchestratePlanApi(makeOrchestrateRequest(), {
        fetcher: vi.fn().mockResolvedValue(nullBodyRes),
        onEvent: () => undefined,
      }),
    ).rejects.toMatchObject({ kind: 'server' });

    await expect(
      api.orchestratePlanApi(makeOrchestrateRequest(), {
        fetcher: vi.fn().mockResolvedValue(new Response(null, { status: 502 })),
        onEvent: () => undefined,
      }),
    ).rejects.toMatchObject({ kind: 'server' });

    // Hook: resolve after cancel (line 145) + empty history fallback (line 155) + raw error (line 165)
    const spy = vi.spyOn(api, 'orchestratePlanApi').mockRejectedValueOnce(new Error('raw boom'));
    const { result } = renderHook(() => useOrchestration());
    await act(async () => {
      await result.current.run(makeOrchestrateRequest());
    });
    expect(result.current.state).toMatchObject({
      status: 'error',
      error: 'Orchestration failed. Please try again.',
    });

    spy.mockResolvedValueOnce({ ...orch, history: [] });
    await act(async () => {
      await result.current.run(makeOrchestrateRequest());
    });
    expect(result.current.state.status).toBe('done');

    let resolveLate: (val: typeof orch) => void = () => undefined;
    spy.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLate = resolve;
        }),
    );
    let lateRun: Promise<unknown> = Promise.resolve();
    act(() => {
      lateRun = result.current.run(makeOrchestrateRequest());
    });
    act(() => {
      result.current.cancel();
    });
    await act(async () => {
      resolveLate(orch);
      await lateRun;
    });
    expect(result.current.state.status).toBe('idle');

    spy.mockImplementationOnce(
      (_req, opts) =>
        new Promise((_, reject) => {
          opts?.signal?.addEventListener('abort', () => {
            opts.onEvent?.({
              type: 'stage',
              agent: 'workhorse',
              stage: 'Late',
              message: 'Late',
              attempt: 1,
              progressPct: 50,
            });
            reject(new Error('aborted'));
          });
        }),
    );
    let pending: Promise<unknown> = Promise.resolve();
    act(() => {
      pending = result.current.run(makeOrchestrateRequest());
    });
    act(() => {
      result.current.cancel();
    });
    await act(async () => {
      await pending;
    });
    expect(result.current.state.status).toBe('idle');
    spy.mockRestore();
  });
});

describe('format helpers', () => {
  it('formats dates and rupee diffs', () => {
    expect(formatDate('2026-07-15')).toContain('15');
    expect(formatDate('garbage')).toBe('garbage');
    expect(signedINR(40_000)).toBe('+₹40,000');
    expect(signedINR(-25_000)).toBe('−₹25,000');
    expect(
      describeChanges('wedding', [
        { category: 'photography', delta: 40_000 },
        { category: 'decor', delta: -25_000 },
      ]),
    ).toBe('Photography & video +₹40,000 · Decoration −₹25,000');
  });
  it('today and ids', () => {
    expect(todayISO(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(todayISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(newId()).not.toBe(newId());
  });
});
