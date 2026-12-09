import { z } from 'zod';

export const CATEGORIES = [
  'venue',
  'catering',
  'decor',
  'photography',
  'entertainment',
  'invitations',
  'transportation',
  'logistics',
  'misc',
  'contingency',
] as const;
export const CategorySchema = z.enum(CATEGORIES);
export type Category = z.infer<typeof CategorySchema>;

export const EVENT_TYPES = [
  'wedding',
  'birthday',
  'anniversary',
  'corporate',
  'conference',
  'college',
  'community',
  'custom',
] as const;
export const EventTypeSchema = z.enum(EVENT_TYPES);
export type EventType = z.infer<typeof EventTypeSchema>;

/** Backward-compatible aliases kept for shared engine and schema callers. */
export const OCCASIONS = EVENT_TYPES;
export const OccasionSchema = EventTypeSchema;
export type Occasion = EventType;

export const CHECKLIST_STAGES = [
  'initial_planning',
  'preparation',
  'arrangements',
  'pre_event_verification',
  'event_day',
  'post_event',
] as const;
export const ChecklistStageSchema = z.enum(CHECKLIST_STAGES);
export type ChecklistStage = z.infer<typeof ChecklistStageSchema>;

export const PRIORITY_LEVELS = ['high', 'medium', 'low'] as const;
export const PrioritySchema = z.enum(PRIORITY_LEVELS);
export type Priority = z.infer<typeof PrioritySchema>;

export const MAX_GUESTS = 100_000;
export const MAX_BUDGET = 100_000_000_000;
export const MAX_QUOTES_PER_CATEGORY = 3;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const hhmmTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const shortText = (max: number) => z.string().max(max);
const rupees = z.number().int().min(0).max(MAX_BUDGET);

export const AllocationSchema = z.object({
  venue: rupees,
  catering: rupees,
  decor: rupees,
  photography: rupees,
  entertainment: rupees,
  invitations: rupees,
  transportation: rupees,
  logistics: rupees,
  misc: rupees,
  contingency: rupees,
});
export type Allocation = z.infer<typeof AllocationSchema>;

export const ScheduleItemSchema = z.object({
  id: shortText(40).min(1),
  startTime: hhmmTime,
  endTime: hhmmTime,
  activity: shortText(120).min(1),
  description: shortText(300).min(1),
  priority: PrioritySchema,
  dependencies: z.array(shortText(40)).max(15),
});
export type ScheduleItem = z.infer<typeof ScheduleItemSchema>;

export const TaskStatusSchema = z.enum(['todo', 'done', 'delayed']);
export const TaskSchema = z.object({
  id: shortText(40).min(1),
  title: shortText(160).min(1),
  description: shortText(300).optional(),
  category: CategorySchema,
  stage: ChecklistStageSchema.default('preparation'),
  priority: PrioritySchema.default('medium'),
  deadline: isoDate.optional(),
  responsibleRole: shortText(60).optional(),
  leadDays: z.number().int().min(0).max(1000),
  durationDays: z.number().int().min(0).max(120),
  dependsOn: z.array(shortText(40)).max(20),
  assignee: shortText(60).optional(),
  status: TaskStatusSchema,
  delayDays: z.number().int().min(0).max(365).optional(),
});
export type Task = z.infer<typeof TaskSchema>;

export const QuoteSchema = z.object({
  vendorName: shortText(120).nullable(),
  category: CategorySchema,
  totalPrice: rupees.nullable(),
  pricePerPlate: rupees.nullable(),
  guestMinimum: z.number().int().min(0).max(MAX_GUESTS).nullable(),
  overtimeFeePerHour: rupees.nullable(),
  taxIncluded: z.boolean().nullable(),
  advancePercent: z.number().min(0).max(100).nullable(),
  inclusions: z.array(shortText(200)).max(20),
  exclusions: z.array(shortText(200)).max(20),
  cancellationPolicy: shortText(400).nullable(),
});
export type Quote = z.infer<typeof QuoteSchema>;

export const StoredQuoteSchema = z.object({
  id: shortText(40).min(1),
  category: CategorySchema,
  quote: QuoteSchema,
  accepted: z.boolean(),
});
export type StoredQuote = z.infer<typeof StoredQuoteSchema>;

export const IntakeSchema = z.object({
  occasion: EventTypeSchema,
  customEventName: shortText(80).optional(),
  city: shortText(80).optional(),
  totalBudget: z.number().int().min(1).max(MAX_BUDGET),
  guests: z.number().int().min(1).max(MAX_GUESTS),
  eventDate: isoDate,
  vibe: shortText(200).optional(),
  priorities: z.array(CategorySchema.exclude(['contingency'])).max(9),
});
export type Intake = z.infer<typeof IntakeSchema>;

export const ReviewFindingSchema = z.object({
  id: shortText(40).min(1),
  deliverable: z.enum(['schedule', 'budget', 'checklist', 'alignment']),
  severity: z.enum(['critical', 'warning']),
  issue: shortText(300).min(1),
  whyItMatters: shortText(300).min(1),
  fixInstruction: shortText(300).min(1),
});
export type ReviewFinding = z.infer<typeof ReviewFindingSchema>;

export const AgentReviewSummarySchema = z.object({
  planningStrategy: shortText(1000),
  constraints: z.array(shortText(200)).max(12),
  validationCriteria: z.array(shortText(200)).max(12),
  reviewStatus: z.enum(['approved', 'approved_with_warnings', 'failed_critical', 'manual']),
  revisionAttempts: z.number().int().min(0).max(5),
  summary: shortText(600),
  findings: z.array(ReviewFindingSchema).max(24),
});
export type AgentReviewSummary = z.infer<typeof AgentReviewSummarySchema>;

export const AllocationNoteSchema = z.object({
  category: CategorySchema,
  reason: shortText(240),
});
export type AllocationNote = z.infer<typeof AllocationNoteSchema>;

export const PlanSchema = z.object({
  version: z.literal(1),
  occasion: EventTypeSchema,
  customEventName: shortText(80).optional(),
  city: shortText(80).optional(),
  totalBudget: rupees,
  guests: z.number().int().min(1).max(MAX_GUESTS),
  eventDate: isoDate,
  vibe: shortText(200),
  priorities: z.array(CategorySchema).max(10),
  activeCategories: z.array(CategorySchema).min(1).max(10).optional(),
  allocation: AllocationSchema,
  allocationNotes: z.array(AllocationNoteSchema).max(10).default([]),
  locked: z.array(CategorySchema).max(10),
  /** Categories where the family/team has already reached out to a vendor. */
  contacted: z.array(CategorySchema).max(10).default([]),
  perPlate: z.number().min(0).max(MAX_BUDGET),
  schedule: z.array(ScheduleItemSchema).max(40).default([]),
  tasks: z.array(TaskSchema).max(60),
  quotes: z.array(StoredQuoteSchema).max(30),
  agentSummary: AgentReviewSummarySchema.optional(),
});
export type Plan = z.infer<typeof PlanSchema>;
