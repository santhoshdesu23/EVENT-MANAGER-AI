import { describe, expect, it } from 'vitest';
import {
  auditBudget,
  auditChecklist,
  auditDeliverables,
  auditSchedule,
  buildPlanFromOrchestration,
  reconcileBudgetAllocations,
} from '../../src/engine';
import {
  makeDevilsAdvocateOutput,
  makeMastermindOutput,
  makeOrchestrateRequest,
  makeWorkhorseOutput,
  TODAY,
} from '../helpers';

describe("deterministic multi-agent validation (Devil's Advocate checks)", () => {
  it('passes valid schedule, budget, and checklist', () => {
    const request = makeOrchestrateRequest();
    const workhorse = makeWorkhorseOutput();
    const audit = auditDeliverables(request, workhorse);
    expect(audit.passedCritical).toBe(true);
    expect(audit.findings).toEqual([]);
  });

  it('detects schedule overlaps, invalid times, cycles, and broken dependencies', () => {
    const [s0, s1, s2] = makeWorkhorseOutput().schedule;
    if (!s0 || !s1 || !s2) throw new Error('Expected 3 schedule items');

    expect(
      auditSchedule([s0, { ...s1, startTime: '09:15' }, s2]).some((f) =>
        f.id.startsWith('sched-overlap'),
      ),
    ).toBe(true);

    expect(
      auditSchedule([{ ...s0, startTime: '10:00', endTime: '09:00' }, s1, s2]).some((f) =>
        f.id.startsWith('sched-time'),
      ),
    ).toBe(true);

    expect(
      auditSchedule([{ ...s0, dependencies: ['s2'] }, { ...s1, dependencies: ['s1'] }, s2]).some(
        (f) => f.id === 'sched-cycle',
      ),
    ).toBe(true);
    expect(auditSchedule([]).some((f) => f.id === 'sched-too-few')).toBe(true);
  });

  it('detects budget sum mismatches, missing contingency, and reconciles integer rounding', () => {
    const workhorse = makeWorkhorseOutput();
    const firstAlloc = workhorse.allocations[0];
    if (!firstAlloc) throw new Error('Expected first allocation');

    const wrong = [{ ...firstAlloc, allocatedAmount: 100_000 }, ...workhorse.allocations.slice(1)];
    expect(auditBudget(wrong, 500_000).some((f) => f.id === 'budget-sum-mismatch')).toBe(true);

    const noContingency = workhorse.allocations.filter((a) => !a.isContingency);
    expect(auditBudget(noContingency, 450_000).some((f) => f.id === 'budget-no-contingency')).toBe(
      true,
    );

    const reconciled = reconcileBudgetAllocations(workhorse.allocations, 500_003);
    expect(reconciled.reduce((s, a) => s + a.allocatedAmount, 0)).toBe(500_003);
    expect(auditBudget(reconciled, 500_003).filter((f) => f.severity === 'critical')).toEqual([]);
  });

  it('detects checklist stage gaps, past-event deadlines, and inverted dependencies', () => {
    const tasks = makeWorkhorseOutput().tasks;
    const afterEvent = tasks.map((t) => (t.id === 't1' ? { ...t, deadline: '2026-07-01' } : t));
    expect(
      auditChecklist(afterEvent, '2026-06-15', TODAY).some((f) =>
        f.id.startsWith('check-after-event'),
      ),
    ).toBe(true);

    const missingVerify = tasks.filter((t) => t.stage !== 'pre_event_verification');
    expect(
      auditChecklist(missingVerify, '2026-06-15', TODAY).some((f) => f.id === 'check-no-verify'),
    ).toBe(true);

    const invertedDep = tasks.map((t) => (t.id === 't1' ? { ...t, deadline: '2026-05-10' } : t));
    expect(
      auditChecklist(invertedDep, '2026-06-15', TODAY).some((f) =>
        f.id.startsWith('check-dep-order'),
      ),
    ).toBe(true);
  });

  it('builds a complete connected Plan from orchestration results', () => {
    const plan = buildPlanFromOrchestration(makeOrchestrateRequest(), {
      mastermind: makeMastermindOutput(),
      workhorse: makeWorkhorseOutput(),
      review: makeDevilsAdvocateOutput(),
      revisionAttempts: 0,
      history: [],
    });
    expect(plan.occasion).toBe('corporate');
    expect(plan.activeCategories).toEqual([
      'venue',
      'catering',
      'entertainment',
      'logistics',
      'contingency',
    ]);
    expect(plan.schedule).toHaveLength(3);
    expect(plan.tasks).toHaveLength(4);
    expect(plan.agentSummary?.reviewStatus).toBe('approved');
  });

  it('covers edge cases in auditBudget, auditChecklist, auditSchedule, and fallbacks', () => {
    const work = makeWorkhorseOutput();
    const baseAlloc = work.allocations;
    const dupAlloc = [baseAlloc[0], ...baseAlloc].filter((a): a is NonNullable<typeof a> =>
      Boolean(a),
    );
    expect(auditBudget(dupAlloc, 500_000).some((f) => f.id.startsWith('budget-dup-'))).toBe(true);
    expect(
      auditBudget(
        [
          {
            category: 'venue',
            allocatedAmount: -10,
            percentage: 10,
            reason: 'r',
            isContingency: false,
          },
          {
            category: 'catering',
            allocatedAmount: 100,
            percentage: 90,
            reason: 'r',
            isContingency: false,
          },
        ],
        90,
      ).map((f) => f.id),
    ).toEqual(expect.arrayContaining(['budget-too-few', 'budget-neg-venue', 'budget-pct-venue']));
    expect(
      auditBudget(
        [
          {
            category: 'venue',
            allocatedAmount: 48_000,
            percentage: 48,
            reason: 'r',
            isContingency: false,
          },
          {
            category: 'catering',
            allocatedAmount: 50_000,
            percentage: 50,
            reason: 'r',
            isContingency: false,
          },
          {
            category: 'contingency',
            allocatedAmount: 2_000,
            percentage: 2,
            reason: 'r',
            isContingency: true,
          },
        ],
        100_000,
      ).some((f) => f.id === 'budget-thin-contingency'),
    ).toBe(true);
    expect(reconcileBudgetAllocations([], 10_000)).toEqual([]);

    const [s0, s1, s2] = work.schedule;
    if (!s0 || !s1 || !s2) throw new Error('Expected 3 items');
    expect(
      auditSchedule([
        { ...s2, dependencies: ['s0', 's1'] },
        { ...s1, id: 's1', startTime: '09:30' },
        { ...s0, startTime: '99:99' },
      ]).some((f) => f.id.startsWith('sched-time')),
    ).toBe(true);
    expect(
      auditSchedule([s0, { ...s1, id: 's1' }, { ...s2, dependencies: ['missing'] }]).map(
        (f) => f.id,
      ),
    ).toEqual(expect.arrayContaining(['sched-dup-s1', 'sched-dep-s3-missing']));
    expect(
      auditSchedule([s0, { ...s1, startTime: '09:30', dependencies: ['s3'] }, s2]).some((f) =>
        f.id.startsWith('sched-order-'),
      ),
    ).toBe(true);
    expect(
      reconcileBudgetAllocations(
        [
          {
            category: 'misc',
            allocatedAmount: 0,
            percentage: 100,
            reason: 'r',
            isContingency: false,
          },
        ],
        0,
      )[0]?.percentage,
    ).toBe(0);

    const tasks = work.tasks;
    expect(auditChecklist(tasks.slice(0, 2), '2026-06-15', TODAY).map((f) => f.id)).toEqual(
      expect.arrayContaining(['check-too-few', 'check-no-verify', 'check-no-event-day']),
    );
    expect(
      auditChecklist(
        tasks.map((t, i) =>
          i === 0
            ? { ...t, id: 'dup', deadline: 'bad-date' }
            : i === 1
              ? { ...t, id: 'dup', deadline: '2025-12-01', dependencies: ['ghost'] }
              : t,
        ),
        '2026-06-15',
        TODAY,
      ).map((f) => f.id),
    ).toEqual(
      expect.arrayContaining([
        'check-dup-dup',
        'check-bad-date-dup',
        'check-past-dup',
        'check-dep-dup-ghost',
      ]),
    );
    expect(
      auditChecklist(
        tasks.map((t, i) => (i === 0 ? { ...t, dependencies: ['t4'] } : t)),
        '2026-06-15',
        TODAY,
      ).some((f) => f.id === 'check-cycle'),
    ).toBe(true);

    const warnedPlan = buildPlanFromOrchestration(
      makeOrchestrateRequest({ eventType: 'custom', customEventName: 'Launch', city: 'Pune' }),
      {
        mastermind: makeMastermindOutput(),
        workhorse: { ...work, allocations: [] },
        review: makeDevilsAdvocateOutput({
          status: 'approved_with_warnings',
          passedCritical: true,
          findings: [
            {
              id: 'w1',
              deliverable: 'budget',
              severity: 'warning',
              issue: 'Warn',
              whyItMatters: 'Why',
              fixInstruction: 'Fix',
            },
          ],
        }),
        revisionAttempts: 1,
        history: [],
      },
    );
    expect(warnedPlan.customEventName).toBe('Launch');
    expect(warnedPlan.city).toBe('Pune');
    expect(warnedPlan.agentSummary?.reviewStatus).toBe('approved_with_warnings');

    const failedAudit = auditDeliverables(makeOrchestrateRequest(), work);
    expect(failedAudit.passedCritical).toBe(true);
    const [firstTask] = work.tasks;
    if (firstTask) {
      const brokenChecklist = auditDeliverables(makeOrchestrateRequest(), {
        ...work,
        tasks: work.tasks.slice(0, 1),
      });
      expect(brokenChecklist.affectedDeliverables).toContain('checklist');
    }

    expect(reconcileBudgetAllocations([], 1000)).toEqual([]);
    const zeroBudgetAudit = auditDeliverables(
      { ...makeOrchestrateRequest(), totalBudget: 0 },
      {
        ...work,
        allocations: work.allocations.map((a) => ({ ...a, allocatedAmount: 0, percentage: 0 })),
      },
    );
    expect(zeroBudgetAudit.findings.some((f) => f.id === 'budget-pct-venue')).toBe(false);
    const [firstBlock] = work.schedule;
    if (firstBlock) {
      const sameStartAudit = auditDeliverables(makeOrchestrateRequest(), {
        ...work,
        schedule: work.schedule.map((s, i) =>
          i === 1 ? { ...s, startTime: firstBlock.startTime, endTime: '11:30' } : s,
        ),
      });
      expect(sameStartAudit.affectedDeliverables).toContain('schedule');
    }
  });
});
