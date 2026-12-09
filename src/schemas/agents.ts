import { z } from 'zod';
import {
  CategorySchema,
  ChecklistStageSchema,
  EventTypeSchema,
  MAX_BUDGET,
  MAX_GUESTS,
  PrioritySchema,
  ReviewFindingSchema,
  ScheduleItemSchema,
} from './base.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const AgentIdSchema = z.enum(['mastermind', 'workhorse', 'devils_advocate']);
export type AgentId = z.infer<typeof AgentIdSchema>;

export const DeliverableKeySchema = z.enum(['schedule', 'budget', 'checklist']);
export type DeliverableKey = z.infer<typeof DeliverableKeySchema>;

export const OrchestratePlanRequestSchema = z.object({
  eventType: EventTypeSchema,
  customEventName: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  eventDate: isoDate,
  totalBudget: z.number().int().min(1).max(MAX_BUDGET),
  guests: z.number().int().min(1).max(MAX_GUESTS),
  vibe: z.string().trim().max(200).default(''),
  priorities: z
    .array(CategorySchema.exclude(['contingency']))
    .max(9)
    .default([]),
  today: isoDate,
});
export type OrchestratePlanRequest = z.infer<typeof OrchestratePlanRequestSchema>;

export const MastermindTaskAssignmentSchema = z.object({
  id: z.string().min(1).max(40),
  title: z.string().min(1).max(120),
  stage: ChecklistStageSchema,
  priority: PrioritySchema,
  assignedTo: z.literal('Workhorse'),
  dependencies: z.array(z.string().max(40)).max(10),
  rationale: z.string().min(1).max(240),
});

export const MastermindOutputSchema = z.object({
  planningStrategy: z.string().min(1).max(1000),
  constraints: z.array(z.string().min(1).max(200)).min(1).max(10),
  taskDecomposition: z.array(MastermindTaskAssignmentSchema).min(3).max(16),
  expectedScheduleStructure: z.object({
    typicalStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    typicalEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    focusBlocks: z.array(z.string().min(1).max(120)).min(2).max(10),
  }),
  expectedBudgetStructure: z.object({
    recommendedCategories: z.array(CategorySchema).min(3).max(10),
    guidanceNotes: z.array(z.string().min(1).max(200)).min(1).max(8),
  }),
  expectedChecklistStructure: z.object({
    stages: z.array(ChecklistStageSchema).min(3).max(6),
    keyFocusAreas: z.array(z.string().min(1).max(160)).min(2).max(10),
  }),
  validationCriteria: z.array(z.string().min(1).max(200)).min(3).max(12),
});
export type MastermindOutput = z.infer<typeof MastermindOutputSchema>;

export const WorkhorseBudgetAllocationSchema = z.object({
  category: CategorySchema,
  allocatedAmount: z.number().int().min(0).max(MAX_BUDGET),
  percentage: z.number().min(0).max(100),
  reason: z.string().min(1).max(240),
  isContingency: z.boolean(),
});
export type WorkhorseBudgetAllocation = z.infer<typeof WorkhorseBudgetAllocationSchema>;

export const WorkhorseChecklistItemSchema = z.object({
  id: z.string().min(1).max(40),
  title: z.string().min(1).max(160),
  description: z.string().min(1).max(300),
  stage: ChecklistStageSchema,
  priority: PrioritySchema,
  deadline: isoDate,
  responsibleRole: z.string().min(1).max(60),
  category: CategorySchema,
  dependencies: z.array(z.string().max(40)).max(10),
});
export type WorkhorseChecklistItem = z.infer<typeof WorkhorseChecklistItemSchema>;

export const WorkhorseScheduleSchema = z.object({
  schedule: z.array(ScheduleItemSchema).min(3).max(24),
});
export const WorkhorseBudgetSchema = z.object({
  allocations: z.array(WorkhorseBudgetAllocationSchema).min(3).max(10),
});
export const WorkhorseChecklistSchema = z.object({
  tasks: z.array(WorkhorseChecklistItemSchema).min(4).max(30),
});

export const WorkhorseOutputSchema = z.object({
  schedule: z.array(ScheduleItemSchema).min(3).max(24),
  allocations: z.array(WorkhorseBudgetAllocationSchema).min(3).max(10),
  tasks: z.array(WorkhorseChecklistItemSchema).min(4).max(30),
});
export type WorkhorseOutput = z.infer<typeof WorkhorseOutputSchema>;

export const DevilsAdvocateOutputSchema = z.object({
  status: z.enum(['approved', 'changes_requested', 'approved_with_warnings']),
  summary: z.string().min(1).max(600),
  passedCritical: z.boolean(),
  affectedDeliverables: z.array(DeliverableKeySchema).max(3),
  findings: z.array(ReviewFindingSchema).max(20),
});
export type DevilsAdvocateOutput = z.infer<typeof DevilsAdvocateOutputSchema>;

export const RevisionHistoryEntrySchema = z.object({
  attempt: z.number().int().min(1).max(5),
  deliverablesWorked: z.array(DeliverableKeySchema),
  review: DevilsAdvocateOutputSchema,
});
export type RevisionHistoryEntry = z.infer<typeof RevisionHistoryEntrySchema>;

export const OrchestratedPlanResponseSchema = z.object({
  mastermind: MastermindOutputSchema,
  workhorse: WorkhorseOutputSchema,
  review: DevilsAdvocateOutputSchema,
  revisionAttempts: z.number().int().min(0).max(5),
  history: z.array(RevisionHistoryEntrySchema).max(5),
});
export type OrchestratedPlanResponse = z.infer<typeof OrchestratedPlanResponseSchema>;

export const RegenerateSectionRequestSchema = z.object({
  request: OrchestratePlanRequestSchema,
  section: DeliverableKeySchema,
  mastermind: MastermindOutputSchema,
  current: WorkhorseOutputSchema,
  feedback: z.string().trim().max(500).optional(),
});
export type RegenerateSectionRequest = z.infer<typeof RegenerateSectionRequestSchema>;

export const RegenerateSectionResponseSchema = z.object({
  section: DeliverableKeySchema,
  workhorse: WorkhorseOutputSchema,
  review: DevilsAdvocateOutputSchema,
});
export type RegenerateSectionResponse = z.infer<typeof RegenerateSectionResponseSchema>;

export const OrchestrationEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('stage'),
    agent: AgentIdSchema,
    stage: z.string().max(80),
    message: z.string().max(240),
    attempt: z.number().int().min(1).max(5),
    progressPct: z.number().int().min(0).max(100),
  }),
  z.object({
    type: z.literal('thought'),
    agent: AgentIdSchema,
    text: z.string().max(2000),
  }),
  z.object({
    type: z.literal('model'),
    agent: AgentIdSchema,
    model: z.string().max(80),
  }),
  z.object({
    type: z.literal('mastermind_done'),
    data: MastermindOutputSchema,
  }),
  z.object({
    type: z.literal('workhorse_done'),
    attempt: z.number().int().min(1).max(5),
    deliverables: z.array(DeliverableKeySchema),
    data: WorkhorseOutputSchema,
  }),
  z.object({
    type: z.literal('review_done'),
    attempt: z.number().int().min(1).max(5),
    review: DevilsAdvocateOutputSchema,
  }),
]);
export type OrchestrationEvent = z.infer<typeof OrchestrationEventSchema>;

export const OrchestrationLineSchema = z.union([
  OrchestrationEventSchema,
  z.object({ type: z.literal('result'), data: z.unknown() }),
  z.object({ type: z.literal('error'), error: z.string().max(64) }),
]);
