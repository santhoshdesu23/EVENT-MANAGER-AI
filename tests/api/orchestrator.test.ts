import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../api/_lib/cache';
import { resetRateLimit } from '../../api/_lib/http';
import { mockReq, mockRes } from './helpers';
import {
  makeDevilsAdvocateOutput,
  makeMastermindOutput,
  makeOrchestrateRequest,
  makeWorkhorseOutput,
} from '../helpers';

vi.mock('../../api/_lib/model', () => ({ callModel: vi.fn() }));

import { callModel, type ModelRequest } from '../../api/_lib/model';
import { orchestratePlan, regenerateSingleSection } from '../../api/_agents/orchestrator';
import { runWorkhorseRevision } from '../../api/_agents/workhorse';
import orchestrateHandler from '../../api/orchestrate-plan';
import regenerateHandler from '../../api/regenerate-section';

const model = vi.mocked(callModel);

describe("multi-agent orchestration (Mastermind -> Workhorse -> Devil's Advocate)", () => {
  beforeEach(() => {
    model.mockReset();
    resetRateLimit();
    clearCache();
  });

  it("runs Mastermind, Workhorse, and Devil's Advocate, forwards stream events, and reconciles small rounding", async () => {
    const mastermind = makeMastermindOutput();
    const baseWork = makeWorkhorseOutput();
    const offByThree = {
      ...baseWork,
      allocations: baseWork.allocations.map((a, i) =>
        i === 0 ? { ...a, allocatedAmount: a.allocatedAmount - 3 } : a,
      ),
    };
    const da = makeDevilsAdvocateOutput();

    model
      .mockImplementationOnce((r: ModelRequest) => {
        r.onEvent?.({ type: 'thought', text: 'Mapping constraints' });
        r.onEvent?.({ type: 'model', model: 'gemini-2.5-flash' });
        return Promise.resolve(JSON.stringify(mastermind));
      })
      .mockImplementationOnce((r: ModelRequest) => {
        r.onEvent?.({ type: 'thought', text: 'Computing split' });
        r.onEvent?.({ type: 'model', model: 'gemini-2.5-flash' });
        return Promise.resolve(JSON.stringify(offByThree));
      })
      .mockImplementationOnce((r: ModelRequest) => {
        r.onEvent?.({ type: 'thought', text: 'Checking invariants' });
        r.onEvent?.({ type: 'model', model: 'gemini-2.5-flash' });
        return Promise.resolve(JSON.stringify(da));
      });

    const events: string[] = [];
    const res = await orchestratePlan(makeOrchestrateRequest(), (e) => {
      events.push(e.type);
    });

    expect(model).toHaveBeenCalledTimes(3);
    expect(res.revisionAttempts).toBe(0);
    expect(res.workhorse.allocations.reduce((s, a) => s + a.allocatedAmount, 0)).toBe(500_000);
    expect(res.review.status).toBe('approved');
    expect(res.review.passedCritical).toBe(true);
    expect(events).toEqual(
      expect.arrayContaining([
        'stage',
        'thought',
        'model',
        'mastermind_done',
        'workhorse_done',
        'review_done',
      ]),
    );
  });

  it('catches a deterministic schedule overlap, sends ONLY schedule back to Workhorse, and passes on revision', async () => {
    const mastermind = makeMastermindOutput();
    const broken = makeWorkhorseOutput({
      schedule: [
        {
          id: 's1',
          startTime: '09:00',
          endTime: '11:00',
          activity: 'Registration',
          description: 'Arrivals.',
          priority: 'high',
          dependencies: [],
        },
        {
          id: 's2',
          startTime: '10:30',
          endTime: '12:00',
          activity: 'Keynote',
          description: 'Overlaps registration.',
          priority: 'high',
          dependencies: ['s1'],
        },
        {
          id: 's3',
          startTime: '12:00',
          endTime: '13:30',
          activity: 'Lunch',
          description: 'Buffet.',
          priority: 'medium',
          dependencies: ['s2'],
        },
      ],
    });
    const fixedSchedule = {
      schedule: makeWorkhorseOutput().schedule,
    };

    model
      .mockResolvedValueOnce(JSON.stringify(mastermind))
      .mockResolvedValueOnce(JSON.stringify(broken))
      .mockResolvedValueOnce(
        JSON.stringify(makeDevilsAdvocateOutput({ status: 'approved', passedCritical: true })),
      )
      .mockResolvedValueOnce(JSON.stringify(fixedSchedule))
      .mockResolvedValueOnce(JSON.stringify(makeDevilsAdvocateOutput()));

    const res = await orchestratePlan(makeOrchestrateRequest());
    expect(model).toHaveBeenCalledTimes(5);
    expect(res.revisionAttempts).toBe(1);
    expect(res.history).toHaveLength(2);
    expect(res.history[0]?.review.passedCritical).toBe(false);
    expect(res.history[0]?.review.affectedDeliverables).toEqual(['schedule']);
    expect(res.history[1]?.deliverablesWorked).toEqual(['schedule']);
    expect(res.review.passedCritical).toBe(true);
    expect(res.workhorse.schedule).toEqual(fixedSchedule.schedule);
  });

  it('respects MAX_REVISIONS (2) and never falsely marks unresolved critical errors as passed', async () => {
    const mastermind = makeMastermindOutput();
    const badBudget = makeWorkhorseOutput({
      allocations: [
        {
          category: 'venue',
          allocatedAmount: 100_000,
          percentage: 20,
          reason: 'r',
          isContingency: false,
        },
        {
          category: 'catering',
          allocatedAmount: 100_000,
          percentage: 20,
          reason: 'r',
          isContingency: false,
        },
        {
          category: 'contingency',
          allocatedAmount: 50_000,
          percentage: 10,
          reason: 'r',
          isContingency: true,
        },
      ],
    });
    const badBudgetOnly = { allocations: badBudget.allocations };
    const optimisticAi = makeDevilsAdvocateOutput({
      status: 'approved',
      passedCritical: true,
      findings: [
        {
          id: 'budget-sum-mismatch',
          deliverable: 'budget',
          severity: 'warning',
          issue: 'Paraphrased duplicate of deterministic finding ID.',
          whyItMatters: 'Prevents duplicate finding keys.',
          fixInstruction: 'Deduplicate by ID.',
        },
      ],
    });

    model
      .mockResolvedValueOnce(JSON.stringify(mastermind))
      .mockResolvedValueOnce(JSON.stringify(badBudget))
      .mockResolvedValueOnce(JSON.stringify(optimisticAi))
      .mockResolvedValueOnce(JSON.stringify(badBudgetOnly))
      .mockResolvedValueOnce(JSON.stringify(optimisticAi))
      .mockResolvedValueOnce(JSON.stringify(badBudgetOnly))
      .mockResolvedValueOnce(JSON.stringify(optimisticAi));

    const res = await orchestratePlan(makeOrchestrateRequest());
    expect(model).toHaveBeenCalledTimes(7);
    expect(res.revisionAttempts).toBe(2);
    expect(res.review.passedCritical).toBe(false);
    expect(res.review.status).toBe('changes_requested');
    expect(res.review.findings.filter((f) => f.id === 'budget-sum-mismatch')).toHaveLength(1);
  });

  it('handles HTTP endpoints, valid orchestration POST, and bounded retry during single-section regeneration', async () => {
    const badOut = mockRes();
    await orchestrateHandler(mockReq({ body: { eventType: 'invalid' } }), badOut.res);
    expect(badOut.out.status).toBe(400);

    model
      .mockResolvedValueOnce(JSON.stringify(makeMastermindOutput()))
      .mockResolvedValueOnce(JSON.stringify(makeWorkhorseOutput()))
      .mockResolvedValueOnce(JSON.stringify(makeDevilsAdvocateOutput()));
    const validOut = mockRes();
    await orchestrateHandler(mockReq({ body: makeOrchestrateRequest() }), validOut.res);
    expect(validOut.out.status).toBe(200);

    model.mockReset();
    model
      .mockResolvedValueOnce(JSON.stringify({ tasks: makeWorkhorseOutput().tasks }))
      .mockResolvedValueOnce(
        JSON.stringify(
          makeDevilsAdvocateOutput({
            status: 'changes_requested',
            passedCritical: false,
            affectedDeliverables: ['checklist'],
            findings: [
              {
                id: 'chk1',
                deliverable: 'checklist',
                severity: 'critical',
                issue: 'Need clearer ownership.',
                whyItMatters: 'Prevents missed handoff.',
                fixInstruction: 'Refine task owner roles.',
              },
            ],
          }),
        ),
      )
      .mockResolvedValueOnce(JSON.stringify({ tasks: makeWorkhorseOutput().tasks }))
      .mockResolvedValueOnce(JSON.stringify(makeDevilsAdvocateOutput()));

    const regenOut = mockRes();
    await regenerateHandler(
      mockReq({
        body: {
          request: makeOrchestrateRequest(),
          section: 'checklist',
          mastermind: makeMastermindOutput(),
          current: makeWorkhorseOutput(),
          feedback: 'Keep deadlines realistic',
        },
      }),
      regenOut.res,
    );
    expect(regenOut.out.status).toBe(200);
    expect(model).toHaveBeenCalledTimes(4);

    // Budget section regeneration handles approved warnings cleanly
    model.mockReset();
    model
      .mockResolvedValueOnce(JSON.stringify({ allocations: makeWorkhorseOutput().allocations }))
      .mockResolvedValueOnce(
        JSON.stringify(
          makeDevilsAdvocateOutput({
            status: 'approved_with_warnings',
            passedCritical: true,
            findings: [
              {
                id: 'w1',
                deliverable: 'budget',
                severity: 'warning',
                issue: 'Consider slightly higher hospitality margin.',
                whyItMatters: 'Guest count may fluctuate.',
                fixInstruction: 'Keep contingency intact.',
              },
            ],
          }),
        ),
      );
    const events: string[] = [];
    const single = await regenerateSingleSection(
      {
        request: makeOrchestrateRequest(),
        section: 'budget',
        mastermind: makeMastermindOutput(),
        current: makeWorkhorseOutput(),
      },
      (e) => events.push(e.type),
    );
    expect(single.review.status).toBe('approved_with_warnings');
    expect(events).toContain('review_done');
  });

  it('aborts cleanly if the caller AbortSignal triggers during orchestration', async () => {
    const ac = new AbortController();
    model.mockResolvedValueOnce(JSON.stringify(makeMastermindOutput()));
    model.mockResolvedValueOnce(
      JSON.stringify(
        makeWorkhorseOutput({
          allocations: makeWorkhorseOutput().allocations.map((a, i) =>
            i === 0 ? { ...a, allocatedAmount: 1000 } : a,
          ),
        }),
      ),
    );
    model.mockImplementationOnce(() => {
      ac.abort();
      return Promise.resolve(JSON.stringify(makeDevilsAdvocateOutput()));
    });
    await expect(
      orchestratePlan(makeOrchestrateRequest(), undefined, ac.signal),
    ).rejects.toMatchObject({ status: 499 });
  });

  it('handles empty priorities/vibe, fallback full revision, and orchestration deadline exhaustion', async () => {
    const mastermind = makeMastermindOutput();
    const work = makeWorkhorseOutput();
    model
      .mockResolvedValueOnce(JSON.stringify(mastermind))
      .mockResolvedValueOnce(JSON.stringify(work))
      .mockResolvedValueOnce(
        JSON.stringify(
          makeDevilsAdvocateOutput({
            status: 'changes_requested',
            passedCritical: false,
            affectedDeliverables: [],
            findings: [
              {
                id: 'align-1',
                deliverable: 'budget',
                severity: 'warning',
                issue: 'Duplicate finding check.',
                whyItMatters: 'Must fit guests and budget.',
                fixInstruction: 'Re-align deliverables.',
              },
              {
                id: 'dup-sched',
                deliverable: 'budget',
                severity: 'warning',
                issue: 'Duplicate finding check.',
                whyItMatters: 'Deduplicate identical issue.',
                fixInstruction: 'Deduplicate identical issue.',
              },
            ],
          }),
        ),
      )
      .mockResolvedValueOnce(JSON.stringify(work))
      .mockResolvedValueOnce(JSON.stringify(makeDevilsAdvocateOutput()));

    const fullRevised = await orchestratePlan(
      makeOrchestrateRequest({ priorities: [], city: 'Mumbai', vibe: '' }),
    );
    expect(fullRevised.revisionAttempts).toBe(1);

    // Multi-deliverable combinations of runWorkhorseRevision
    model
      .mockResolvedValueOnce(
        JSON.stringify({ schedule: work.schedule, allocations: work.allocations }),
      )
      .mockResolvedValueOnce(JSON.stringify({ schedule: work.schedule, tasks: work.tasks }))
      .mockResolvedValueOnce(JSON.stringify({ allocations: work.allocations, tasks: work.tasks }));
    await expect(
      runWorkhorseRevision(makeOrchestrateRequest(), mastermind, work, ['schedule', 'budget'], []),
    ).resolves.toMatchObject({ schedule: work.schedule });
    await expect(
      runWorkhorseRevision(
        makeOrchestrateRequest(),
        mastermind,
        work,
        ['schedule', 'checklist'],
        [],
      ),
    ).resolves.toMatchObject({ tasks: work.tasks });
    await expect(
      runWorkhorseRevision(makeOrchestrateRequest(), mastermind, work, ['budget', 'checklist'], []),
    ).resolves.toMatchObject({ allocations: work.allocations });

    const nowSpy = vi.spyOn(Date, 'now').mockReturnValueOnce(1000).mockReturnValue(100_000);
    try {
      await expect(orchestratePlan(makeOrchestrateRequest())).rejects.toMatchObject({
        status: 504,
        code: 'AI_TIMEOUT',
      });
    } finally {
      nowSpy.mockRestore();
    }
  });
});
