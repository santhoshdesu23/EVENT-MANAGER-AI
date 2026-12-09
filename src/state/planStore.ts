import { useEffect, useReducer } from 'react';
import {
  acceptQuote,
  activeCategoriesOf,
  addQuote,
  applyOption,
  formatINR,
  redistribute,
  removeQuote,
  setTotalBudget,
  toggleContacted,
  unacceptCategory,
  type BudgetChange,
  type TradeoffOption,
} from '../engine/index.js';
import { MAX_GUESTS, type Category, type Plan, type Quote } from '../schemas/index.js';
import { planFromHash } from './share.js';
import { parsePlan } from './validate.js';

export const STORAGE_KEY = 'pranalika.plan.v1';

export interface ToastData {
  key: number;
  changes: BudgetChange[];
  note?: string;
}

export interface StoreState {
  plan: Plan | null;
  toast: ToastData | null;
  seq: number;
  /** True when viewing an un-saved shared link so local storage isn't silently overwritten. */
  sharedPreview: boolean;
}

export type Action =
  | { type: 'create'; plan: Plan }
  | { type: 'replace'; plan: Plan }
  | { type: 'commitShared' }
  | { type: 'reset' }
  | { type: 'setAmount'; category: Category; amount: number }
  | { type: 'toggleLock'; category: Category }
  | { type: 'toggleContacted'; category: Category }
  | { type: 'setGuests'; guests: number }
  | { type: 'setPerPlate'; perPlate: number }
  | { type: 'setTotal'; total: number }
  | { type: 'applyOption'; option: TradeoffOption }
  | { type: 'setTaskStatus'; id: string; status: 'todo' | 'done' }
  | { type: 'setDelay'; id: string; days: number }
  | { type: 'setAssignee'; id: string; assignee: string }
  | { type: 'addQuote'; quote: Quote; id: string; accept: boolean }
  | { type: 'acceptQuote'; id: string }
  | { type: 'unacceptQuote'; category: Category }
  | { type: 'removeQuote'; id: string }
  | { type: 'dismissToast' };

function withPlan(state: StoreState, plan: Plan, toast?: Omit<ToastData, 'key'>): StoreState {
  const seq = state.seq + 1;
  return {
    plan,
    seq,
    toast: toast ? { ...toast, key: seq } : state.toast,
    sharedPreview: false,
  };
}

export function reducer(state: StoreState, action: Action): StoreState {
  if (action.type === 'create' || action.type === 'replace') {
    return { plan: action.plan, toast: null, seq: state.seq + 1, sharedPreview: false };
  }
  if (action.type === 'commitShared') {
    return { ...state, sharedPreview: false, seq: state.seq + 1 };
  }
  if (action.type === 'reset')
    return { plan: null, toast: null, seq: state.seq + 1, sharedPreview: false };
  if (action.type === 'dismissToast') return { ...state, toast: null };
  const plan = state.plan;
  if (!plan) return state;

  switch (action.type) {
    case 'setAmount': {
      if (plan.locked.includes(action.category)) return state;
      const result = redistribute(
        plan.allocation,
        action.category,
        action.amount,
        plan.locked,
        activeCategoriesOf(plan),
      );
      if (result.changes.length === 0 && !result.capped) return state;
      const note = result.capped
        ? `Capped at ${formatINR(result.applied)}. Unlock other categories to go further.`
        : undefined;
      return withPlan(
        state,
        { ...plan, allocation: result.allocation },
        { changes: result.changes, note },
      );
    }
    case 'toggleLock': {
      const locked = plan.locked.includes(action.category)
        ? plan.locked.filter((c) => c !== action.category)
        : [...plan.locked, action.category];
      return withPlan(state, { ...plan, locked });
    }
    case 'toggleContacted':
      return withPlan(state, toggleContacted(plan, action.category));
    case 'setGuests':
      return withPlan(state, {
        ...plan,
        guests: Math.min(MAX_GUESTS, Math.max(1, Math.floor(action.guests))),
      });
    case 'setPerPlate':
      return withPlan(state, { ...plan, perPlate: Math.max(0, action.perPlate) });
    case 'setTotal':
      return withPlan(state, setTotalBudget(plan, action.total));
    case 'applyOption': {
      const next = applyOption(plan, action.option);
      const note =
        action.option.newGuests != null
          ? `Guest count is now ${action.option.newGuests}.`
          : undefined;
      return withPlan(state, next, { changes: action.option.changes, note });
    }
    case 'setTaskStatus':
      return withPlan(state, {
        ...plan,
        tasks: plan.tasks.map((t) =>
          t.id === action.id ? { ...t, status: action.status, delayDays: undefined } : t,
        ),
      });
    case 'setDelay':
      return withPlan(state, {
        ...plan,
        tasks: plan.tasks.map((t) =>
          t.id === action.id
            ? action.days > 0
              ? {
                  ...t,
                  status: 'delayed' as const,
                  delayDays: Math.min(365, Math.floor(action.days)),
                }
              : { ...t, status: 'todo' as const, delayDays: undefined }
            : t,
        ),
      });
    case 'setAssignee':
      return withPlan(state, {
        ...plan,
        tasks: plan.tasks.map((t) =>
          t.id === action.id ? { ...t, assignee: action.assignee.slice(0, 60) } : t,
        ),
      });
    case 'addQuote': {
      const added = addQuote(plan, action.quote, action.id);
      if (!added.added) return state;
      return withPlan(state, action.accept ? acceptQuote(added.plan, action.id) : added.plan);
    }
    case 'acceptQuote':
      return withPlan(state, acceptQuote(plan, action.id));
    case 'unacceptQuote':
      return withPlan(state, unacceptCategory(plan, action.category));
    case 'removeQuote':
      return withPlan(state, removeQuote(plan, action.id));
  }
}

export interface InitialLoad {
  plan: Plan | null;
  storedPlan?: Plan | null;
  sharedPreview?: boolean;
  notice: { kind: 'shared' | 'bad_link'; message: string } | null;
}

/** Share link wins for display without overwriting an existing saved local plan until edited or saved. */
export function loadInitial(hash: string, storage: Pick<Storage, 'getItem'> | null): InitialLoad {
  const stored = loadStored(storage);
  const shared = planFromHash(hash);
  if (shared) {
    return shared.ok
      ? {
          plan: shared.plan,
          storedPlan: stored,
          sharedPreview: stored !== null,
          notice: {
            kind: 'shared',
            message: stored
              ? 'Previewing a shared plan. Your previous saved plan in this browser is preserved until you edit or save this one.'
              : 'Opened a shared plan. Your changes stay in this browser.',
          },
        }
      : {
          plan: stored,
          storedPlan: stored,
          sharedPreview: false,
          notice: {
            kind: 'bad_link',
            message:
              shared.reason === 'too_large'
                ? 'That share link is too large to open.'
                : 'That share link could not be opened. It may be damaged or from another version.',
          },
        };
  }
  return { plan: stored, storedPlan: stored, sharedPreview: false, notice: null };
}

function loadStored(storage: Pick<Storage, 'getItem'> | null): Plan | null {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    return raw ? parsePlan(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function usePlanStore(initial: InitialLoad) {
  const [state, dispatch] = useReducer(reducer, {
    plan: initial.plan,
    toast: null,
    seq: 0,
    sharedPreview: Boolean(initial.sharedPreview),
  });

  useEffect(() => {
    if (state.sharedPreview) return;
    try {
      const storage = safeStorage();
      if (!storage) return;
      if (state.plan) storage.setItem(STORAGE_KEY, JSON.stringify(state.plan));
      else storage.removeItem(STORAGE_KEY);
    } catch {
      // Autosave is best effort: private mode or a full disk must never break the app.
    }
  }, [state.plan, state.sharedPreview]);

  return { state, dispatch };
}

export { safeStorage };
