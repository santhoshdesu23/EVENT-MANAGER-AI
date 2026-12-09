import type { Category, ChecklistStage, EventType } from '../schemas/index.js';

export const OCCASION_LABELS: Record<EventType, string> = {
  wedding: 'Wedding',
  birthday: 'Birthday celebration',
  anniversary: 'Anniversary',
  corporate: 'Corporate event',
  conference: 'Conference',
  college: 'College event',
  community: 'Community event',
  custom: 'Custom event',
};

export function eventTypeLabel(occasion: EventType, customEventName?: string): string {
  const custom = customEventName?.trim();
  return occasion === 'custom' && custom ? custom : OCCASION_LABELS[occasion];
}

export const STAGE_LABELS: Record<ChecklistStage, string> = {
  initial_planning: 'Initial planning',
  preparation: 'Preparation',
  arrangements: 'Arrangements',
  pre_event_verification: 'Pre-event verification',
  event_day: 'Event day',
  post_event: 'Post-event activities',
};

/** Relevant budget categories per event type (never forcing every category into every event). */
export const ACTIVE_CATEGORIES: Record<EventType, readonly Category[]> = {
  wedding: [
    'venue',
    'catering',
    'decor',
    'photography',
    'entertainment',
    'invitations',
    'transportation',
    'misc',
    'contingency',
  ],
  birthday: [
    'venue',
    'catering',
    'decor',
    'photography',
    'entertainment',
    'invitations',
    'misc',
    'contingency',
  ],
  anniversary: [
    'venue',
    'catering',
    'decor',
    'photography',
    'entertainment',
    'invitations',
    'misc',
    'contingency',
  ],
  corporate: [
    'venue',
    'catering',
    'entertainment',
    'transportation',
    'logistics',
    'misc',
    'contingency',
  ],
  conference: [
    'venue',
    'catering',
    'photography',
    'entertainment',
    'invitations',
    'transportation',
    'logistics',
    'contingency',
  ],
  college: ['venue', 'catering', 'decor', 'entertainment', 'logistics', 'misc', 'contingency'],
  community: [
    'venue',
    'catering',
    'decor',
    'photography',
    'entertainment',
    'logistics',
    'misc',
    'contingency',
  ],
  custom: ['venue', 'catering', 'decor', 'entertainment', 'logistics', 'misc', 'contingency'],
};

/** Allocation percentages (each row sums to 100; unused categories are 0). */
export const ALLOCATION_PRESETS: Record<EventType, Record<Category, number>> = {
  wedding: {
    venue: 19,
    catering: 32,
    decor: 11,
    photography: 10,
    entertainment: 7,
    invitations: 3,
    transportation: 4,
    logistics: 0,
    misc: 4,
    contingency: 10,
  },
  birthday: {
    venue: 15,
    catering: 30,
    decor: 14,
    photography: 6,
    entertainment: 18,
    invitations: 2,
    transportation: 0,
    logistics: 0,
    misc: 5,
    contingency: 10,
  },
  anniversary: {
    venue: 20,
    catering: 33,
    decor: 10,
    photography: 10,
    entertainment: 9,
    invitations: 3,
    transportation: 0,
    logistics: 0,
    misc: 5,
    contingency: 10,
  },
  corporate: {
    venue: 24,
    catering: 28,
    decor: 0,
    photography: 0,
    entertainment: 14,
    invitations: 0,
    transportation: 8,
    logistics: 11,
    misc: 5,
    contingency: 10,
  },
  conference: {
    venue: 24,
    catering: 24,
    decor: 0,
    photography: 5,
    entertainment: 14,
    invitations: 3,
    transportation: 8,
    logistics: 12,
    misc: 0,
    contingency: 10,
  },
  college: {
    venue: 18,
    catering: 22,
    decor: 12,
    photography: 0,
    entertainment: 22,
    invitations: 0,
    transportation: 0,
    logistics: 11,
    misc: 5,
    contingency: 10,
  },
  community: {
    venue: 19,
    catering: 24,
    decor: 14,
    photography: 5,
    entertainment: 14,
    invitations: 0,
    transportation: 0,
    logistics: 10,
    misc: 4,
    contingency: 10,
  },
  custom: {
    venue: 20,
    catering: 28,
    decor: 10,
    photography: 0,
    entertainment: 12,
    invitations: 0,
    transportation: 0,
    logistics: 12,
    misc: 8,
    contingency: 10,
  },
};

const BASE_LABELS: Record<Category, string> = {
  venue: 'Venue',
  catering: 'Food & catering',
  decor: 'Decoration',
  photography: 'Photography & video',
  entertainment: 'Entertainment',
  invitations: 'Invitations',
  transportation: 'Transportation',
  logistics: 'Logistics',
  misc: 'Miscellaneous',
  contingency: 'Emergency contingency',
};

const LABEL_OVERRIDES: Partial<Record<EventType, Partial<Record<Category, string>>>> = {
  birthday: { entertainment: 'Games & activities', misc: 'Return gifts' },
  anniversary: { entertainment: 'Tribute & AV' },
  corporate: { entertainment: 'AV & stage production', logistics: 'Operations & check-in' },
  conference: { entertainment: 'Speakers & AV', invitations: 'Registrations & badges' },
  college: { entertainment: 'Performers, sound & lights', logistics: 'Security & staging' },
  community: { logistics: 'Permits & safety' },
};

export function categoryLabel(occasion: EventType, category: Category): string {
  return LABEL_OVERRIDES[occasion]?.[category] ?? BASE_LABELS[category];
}

export function defaultReasonFor(occasion: EventType, category: Category): string {
  const label = categoryLabel(occasion, category);
  if (category === 'contingency') {
    return 'Reserved 10% emergency buffer for last-minute price changes or add-ons.';
  }
  return `Estimated ${label.toLowerCase()} share scaled for a ${OCCASION_LABELS[occasion].toLowerCase()}.`;
}
