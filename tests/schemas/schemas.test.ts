import { describe, expect, it } from 'vitest';
import {
  DevilsAdvocateOutputSchema,
  ExtractedQuoteSchema,
  IdeasSchema,
  IntakeParseSchema,
  IntakeSchema,
  MastermindOutputSchema,
  OrchestratePlanRequestSchema,
  PlanSchema,
  QuoteSchema,
  WorkhorseOutputSchema,
} from '../../src/schemas';
import { parsePlan } from '../../src/state/validate';
import {
  makeDevilsAdvocateOutput,
  makeIntake,
  makeMastermindOutput,
  makeOrchestrateRequest,
  makePlan,
  makeQuote,
  makeWorkhorseOutput,
} from '../helpers';

describe('PlanSchema', () => {
  it('accepts a freshly created plan, round-tripped through JSON', () => {
    const plan = makePlan();
    expect(PlanSchema.safeParse(JSON.parse(JSON.stringify(plan))).success).toBe(true);
  });

  it('migrates legacy kids_birthday and milestone plans safely', () => {
    const legacy = {
      ...makePlan(),
      occasion: 'kids_birthday',
      allocation: {
        venue: 100_000,
        catering: 250_000,
        decor: 100_000,
        photography: 50_000,
        entertainment: 150_000,
        misc: 50_000,
        contingency: 100_000,
      },
    };
    const parsed = parsePlan(legacy);
    expect(parsed?.occasion).toBe('birthday');
    expect(parsed?.allocation.logistics).toBe(0);
  });

  it('rejects malicious or malformed share-link payloads', () => {
    const plan = makePlan();
    const bad: unknown[] = [
      null,
      'string',
      {},
      { ...plan, version: 2 },
      { ...plan, guests: -1 },
      { ...plan, guests: 1e12 },
      { ...plan, totalBudget: 1.5 },
      { ...plan, eventDate: '<script>alert(1)</script>' },
      { ...plan, occasion: 'rave' },
      { ...plan, allocation: { ...plan.allocation, venue: -5 } },
      { ...plan, tasks: Array.from({ length: 500 }, () => plan.tasks[0]) },
      { ...plan, vibe: 'x'.repeat(5000) },
      { ...plan, tasks: [{ ...plan.tasks[0], title: 'x'.repeat(1000) }] },
      {
        ...plan,
        quotes: [{ id: 'q', category: 'catering', accepted: true, quote: { totalPrice: 'free' } }],
      },
    ];
    for (const b of bad) expect(PlanSchema.safeParse(b).success).toBe(false);
  });

  it('strips unknown keys such as __proto__ pollution attempts', () => {
    const parsed = PlanSchema.parse(
      JSON.parse(JSON.stringify({ ...makePlan(), extra: 1, ['__proto__']: { x: 1 } })),
    );
    expect('extra' in parsed).toBe(false);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });
});

describe('Agent and Intake schemas', () => {
  it('validates multi-agent request and outputs', () => {
    expect(OrchestratePlanRequestSchema.safeParse(makeOrchestrateRequest()).success).toBe(true);
    expect(MastermindOutputSchema.safeParse(makeMastermindOutput()).success).toBe(true);
    expect(WorkhorseOutputSchema.safeParse(makeWorkhorseOutput()).success).toBe(true);
    expect(DevilsAdvocateOutputSchema.safeParse(makeDevilsAdvocateOutput()).success).toBe(true);
  });

  it('requires essentials and caps values in IntakeSchema', () => {
    expect(IntakeSchema.safeParse(makeIntake()).success).toBe(true);
    expect(IntakeSchema.safeParse(makeIntake({ totalBudget: 0 })).success).toBe(false);
    expect(IntakeSchema.safeParse(makeIntake({ guests: 0 })).success).toBe(false);
    expect(IntakeSchema.safeParse({ ...makeIntake(), eventDate: 'tomorrow' }).success).toBe(false);
    expect(IntakeSchema.safeParse({ ...makeIntake(), priorities: ['contingency'] }).success).toBe(
      false,
    );
  });
});

describe('QuoteSchema and AI outputs', () => {
  it('accepts an all-null quote and rejects invalid amounts', () => {
    expect(QuoteSchema.safeParse(makeQuote()).success).toBe(true);
    expect(QuoteSchema.safeParse(makeQuote({ totalPrice: -1 })).success).toBe(false);
    expect(QuoteSchema.safeParse(makeQuote({ advancePercent: 150 })).success).toBe(false);
  });

  it('extracted quote omits category and IntakeParse rejects bad enums', () => {
    const rest: Record<string, unknown> = { ...makeQuote() };
    delete rest.category;
    expect(ExtractedQuoteSchema.safeParse(rest).success).toBe(true);
    expect(
      IntakeParseSchema.safeParse({
        occasion: 'party',
        totalBudget: null,
        guests: null,
        eventDate: null,
        vibe: null,
        nonNegotiables: [],
        city: null,
      }).success,
    ).toBe(false);
  });

  it('Ideas requires at least one theme', () => {
    expect(
      IdeasSchema.safeParse({
        themes: [],
        activities: ['a'],
        foodStyle: ['b'],
        personalTouches: [],
      }).success,
    ).toBe(false);
  });
});
