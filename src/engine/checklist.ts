import type { Category, EventType, Plan } from '../schemas/index.js';
import { activeCategoriesOf } from './budget.js';
import { categoryLabel } from './presets.js';

export type VendorStatus = 'not_started' | 'contacted' | 'quote_received' | 'quote_accepted';

export const VENDOR_STATUS_LABELS: Record<VendorStatus, string> = {
  not_started: 'Not started',
  contacted: 'Contacted',
  quote_received: 'Quotation received',
  quote_accepted: 'Quotation accepted',
};

type Bookable = Exclude<Category, 'contingency'>;

const DEFAULT_HINTS: Record<Bookable, string> = {
  venue: 'Hall, lawn, auditorium or event space',
  catering: 'Food, beverages and menu tasting',
  decor: 'Stage, floral, signage or theme props',
  photography: 'Photography and video coverage',
  entertainment: 'Sound, AV, DJ or live performers',
  invitations: 'Invitations, badges or registration',
  transportation: 'Guest shuttles, pickups or valet',
  logistics: 'Staging, power backup, permits and staff',
  misc: 'Gifts, supplies and contingency items',
};

const OCCASION_HINTS: Partial<Record<EventType, Partial<Record<Bookable, string>>>> = {
  wedding: {
    venue: 'Banquet hall, lawn or resort',
    catering: 'Caterer and menu tasting',
    decor: 'Decorator, florist and mandap',
    entertainment: 'DJ and sangeet performers',
    misc: 'Pandit, mehendi and favours',
  },
  birthday: {
    venue: 'Party hall or home setup',
    catering: 'Cake and kid/guest-friendly menu',
    decor: 'Balloons, backdrop and theme props',
    entertainment: 'Entertainer and games host',
    misc: 'Return gifts and party favours',
  },
  corporate: {
    venue: 'Conference hall, hotel or campus auditorium',
    entertainment: 'AV, projection and stage sound',
    logistics: 'Check-in desk, security and IT support',
  },
  conference: {
    venue: 'Main auditorium and breakout rooms',
    invitations: 'Registration portal and attendee badges',
    entertainment: 'Keynote AV, mics and recording rig',
    logistics: 'Signage, Wi-Fi and stage crew',
  },
  college: {
    venue: 'Campus ground or auditorium',
    entertainment: 'Performers, stage sound and lighting',
    logistics: 'Barricades, security and campus passes',
  },
  community: {
    venue: 'Community ground or hall',
    catering: 'Caterer or prasad/langar kitchen',
    decor: 'Pandal, stage and lighting',
    logistics: 'Permits, fire safety and first aid',
  },
};

export interface ChecklistItem {
  category: Bookable;
  label: string;
  hint: string;
  status: VendorStatus;
  quotes: number;
}

/** Status is derived from what the plan knows for active bookable categories. */
export function vendorChecklist(plan: Plan): ChecklistItem[] {
  return activeCategoriesOf(plan)
    .filter((c): c is Bookable => c !== 'contingency')
    .map((category) => {
      const quotes = plan.quotes.filter((q) => q.category === category);
      const status: VendorStatus = quotes.some((q) => q.accepted)
        ? 'quote_accepted'
        : quotes.length > 0
          ? 'quote_received'
          : plan.contacted.includes(category)
            ? 'contacted'
            : 'not_started';
      return {
        category,
        label: categoryLabel(plan.occasion, category),
        hint: OCCASION_HINTS[plan.occasion]?.[category] ?? DEFAULT_HINTS[category],
        status,
        quotes: quotes.length,
      };
    });
}

export function toggleContacted(plan: Plan, category: Category): Plan {
  const contacted = plan.contacted.includes(category)
    ? plan.contacted.filter((c) => c !== category)
    : [...plan.contacted, category];
  return { ...plan, contacted };
}
