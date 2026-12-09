import { createPlan } from '../src/engine/index.js';
import type {
  Category,
  DevilsAdvocateOutput,
  EventType,
  Intake,
  MastermindOutput,
  OrchestratePlanRequest,
  Plan,
  Quote,
  WorkhorseOutput,
} from '../src/schemas/index.js';

export const TODAY = '2026-01-01';
export const EVENT = '2026-07-15';

export function makeIntake(over: Partial<Intake> = {}): Intake {
  return {
    occasion: 'wedding',
    totalBudget: 800_000,
    guests: 200,
    eventDate: EVENT,
    vibe: 'simple ceremony, premium food',
    priorities: ['catering'],
    ...over,
  };
}

export function makePlan(over: Partial<Intake> = {}, occasion: EventType = 'wedding'): Plan {
  return createPlan(makeIntake({ occasion, ...over }));
}

export function makeQuote(over: Partial<Quote> = {}, category: Category = 'catering'): Quote {
  return {
    vendorName: 'Shree Caterers',
    category,
    totalPrice: null,
    pricePerPlate: null,
    guestMinimum: null,
    overtimeFeePerHour: null,
    taxIncluded: null,
    advancePercent: null,
    inclusions: [],
    exclusions: [],
    cancellationPolicy: null,
    ...over,
  };
}

export function makeOrchestrateRequest(
  over: Partial<OrchestratePlanRequest> = {},
): OrchestratePlanRequest {
  return {
    eventType: 'corporate',
    eventDate: '2026-06-15',
    totalBudget: 500_000,
    guests: 120,
    vibe: 'formal summit',
    priorities: ['catering'],
    today: TODAY,
    ...over,
  };
}

export function makeMastermindOutput(over: Partial<MastermindOutput> = {}): MastermindOutput {
  return {
    planningStrategy: 'Stage venue, AV, and catering early while protecting a 10% contingency.',
    constraints: ['Total budget capped at ₹5,00,000', 'Event date 2026-06-15'],
    taskDecomposition: [
      {
        id: 't-venue',
        title: 'Book conference venue',
        stage: 'initial_planning',
        priority: 'high',
        assignedTo: 'Workhorse',
        dependencies: [],
        rationale: 'Anchors date and seating capacity.',
      },
      {
        id: 't-cater',
        title: 'Confirm catering',
        stage: 'preparation',
        priority: 'high',
        assignedTo: 'Workhorse',
        dependencies: ['t-venue'],
        rationale: 'Scales with 120 attendees.',
      },
      {
        id: 't-verify',
        title: 'Final AV & headcount check',
        stage: 'pre_event_verification',
        priority: 'high',
        assignedTo: 'Workhorse',
        dependencies: ['t-cater'],
        rationale: 'Prevents event-day surprises.',
      },
    ],
    expectedScheduleStructure: {
      typicalStart: '09:00',
      typicalEnd: '17:00',
      focusBlocks: ['Registration', 'Keynote', 'Lunch', 'Workshops'],
    },
    expectedBudgetStructure: {
      recommendedCategories: ['venue', 'catering', 'entertainment', 'logistics', 'contingency'],
      guidanceNotes: ['Keep 10% contingency', 'Do not force irrelevant categories'],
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
      keyFocusAreas: ['Venue', 'AV', 'Catering', 'Verification'],
    },
    validationCriteria: [
      'Schedule intervals must not overlap',
      'Budget must sum exactly to 500000',
      'Checklist must cover pre_event_verification and event_day',
    ],
    ...over,
  };
}

export function makeWorkhorseOutput(over: Partial<WorkhorseOutput> = {}): WorkhorseOutput {
  return {
    schedule: [
      {
        id: 's1',
        startTime: '08:30',
        endTime: '09:30',
        activity: 'Check-in & breakfast',
        description: 'Badge pickup and welcome refreshments.',
        priority: 'high',
        dependencies: [],
      },
      {
        id: 's2',
        startTime: '09:30',
        endTime: '12:00',
        activity: 'Opening keynote',
        description: 'Leadership talks and Q&A.',
        priority: 'high',
        dependencies: ['s1'],
      },
      {
        id: 's3',
        startTime: '12:00',
        endTime: '13:30',
        activity: 'Networking lunch',
        description: 'Buffet lunch for 120 guests.',
        priority: 'medium',
        dependencies: ['s2'],
      },
    ],
    allocations: [
      {
        category: 'venue',
        allocatedAmount: 150_000,
        percentage: 30,
        reason: 'Main hall rental and breakout space.',
        isContingency: false,
      },
      {
        category: 'catering',
        allocatedAmount: 175_000,
        percentage: 35,
        reason: 'Breakfast, tea breaks, and lunch for 120 attendees.',
        isContingency: false,
      },
      {
        category: 'entertainment',
        allocatedAmount: 75_000,
        percentage: 15,
        reason: 'Stage AV, microphones, and projection.',
        isContingency: false,
      },
      {
        category: 'logistics',
        allocatedAmount: 50_000,
        percentage: 10,
        reason: 'Signage, badges, and registration staff.',
        isContingency: false,
      },
      {
        category: 'contingency',
        allocatedAmount: 50_000,
        percentage: 10,
        reason: '10% emergency contingency buffer.',
        isContingency: true,
      },
    ],
    tasks: [
      {
        id: 't1',
        title: 'Lock conference venue',
        description: 'Confirm auditorium capacity and Wi-Fi.',
        stage: 'initial_planning',
        priority: 'high',
        deadline: '2026-04-01',
        responsibleRole: 'Ops lead',
        category: 'venue',
        dependencies: [],
      },
      {
        id: 't2',
        title: 'Book caterer & AV rig',
        description: 'Contract menu and sound equipment.',
        stage: 'preparation',
        priority: 'high',
        deadline: '2026-05-01',
        responsibleRole: 'Hospitality lead',
        category: 'catering',
        dependencies: ['t1'],
      },
      {
        id: 't3',
        title: 'Run AV & headcount verification',
        description: 'Final dry run and attendee manifest lock.',
        stage: 'pre_event_verification',
        priority: 'high',
        deadline: '2026-06-13',
        responsibleRole: 'Ops lead',
        category: 'logistics',
        dependencies: ['t2'],
      },
      {
        id: 't4',
        title: 'Execute event-day check-in',
        description: 'Manage registration desk and cues.',
        stage: 'event_day',
        priority: 'high',
        deadline: '2026-06-15',
        responsibleRole: 'Ops lead',
        category: 'venue',
        dependencies: ['t3'],
      },
    ],
    ...over,
  };
}

export function makeDevilsAdvocateOutput(
  over: Partial<DevilsAdvocateOutput> = {},
): DevilsAdvocateOutput {
  return {
    status: 'approved',
    summary: 'Schedule, budget, and checklist are consistent and aligned.',
    passedCritical: true,
    affectedDeliverables: [],
    findings: [],
    ...over,
  };
}
