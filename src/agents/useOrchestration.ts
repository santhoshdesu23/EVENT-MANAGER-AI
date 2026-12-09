import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, orchestratePlanApi } from '../lib/api.js';
import type {
  AgentId,
  DeliverableKey,
  MastermindOutput,
  OrchestratePlanRequest,
  OrchestratedPlanResponse,
  OrchestrationEvent,
  RevisionHistoryEntry,
  WorkhorseOutput,
} from '../schemas/index.js';

export type OrchestrationStatus = 'idle' | 'running' | 'error' | 'done';

export interface OrchestrationState {
  status: OrchestrationStatus;
  activeAgent: AgentId | null;
  stage: string;
  message: string;
  attempt: number;
  progressPct: number;
  thoughts: Record<AgentId, string[]>;
  models: Record<AgentId, string | null>;
  completedSteps: string[];
  mastermind: MastermindOutput | null;
  workhorse: WorkhorseOutput | null;
  lastDeliverables: DeliverableKey[];
  reviews: RevisionHistoryEntry[];
  result: OrchestratedPlanResponse | null;
  error: string | null;
}

const INITIAL_STATE: OrchestrationState = {
  status: 'idle',
  activeAgent: null,
  stage: '',
  message: '',
  attempt: 1,
  progressPct: 0,
  thoughts: { mastermind: [], workhorse: [], devils_advocate: [] },
  models: { mastermind: null, workhorse: null, devils_advocate: null },
  completedSteps: [],
  mastermind: null,
  workhorse: null,
  lastDeliverables: [],
  reviews: [],
  result: null,
  error: null,
};

function applyEvent(state: OrchestrationState, event: OrchestrationEvent): OrchestrationState {
  switch (event.type) {
    case 'stage':
      return {
        ...state,
        activeAgent: event.agent,
        stage: event.stage,
        message: event.message,
        attempt: event.attempt,
        progressPct: event.progressPct,
      };
    case 'thought':
      return {
        ...state,
        thoughts: {
          ...state.thoughts,
          [event.agent]: [...state.thoughts[event.agent], event.text].slice(-10),
        },
      };
    case 'model':
      return {
        ...state,
        models: { ...state.models, [event.agent]: event.model },
      };
    case 'mastermind_done':
      return {
        ...state,
        mastermind: event.data,
        completedSteps: [...state.completedSteps, 'Mastermind completed planning decomposition'],
      };
    case 'workhorse_done':
      return {
        ...state,
        workhorse: event.data,
        lastDeliverables: event.deliverables,
        completedSteps: [
          ...state.completedSteps,
          `Workhorse delivered ${event.deliverables.join(', ')} (pass ${event.attempt})`,
        ],
      };
    case 'review_done': {
      const entry: RevisionHistoryEntry = {
        attempt: event.attempt,
        deliverablesWorked: state.lastDeliverables,
        review: event.review,
      };
      return {
        ...state,
        reviews: [...state.reviews, entry],
        completedSteps: [
          ...state.completedSteps,
          `Devil’s Advocate review #${event.attempt}: ${event.review.status.replace(/_/g, ' ')}`,
        ],
      };
    }
  }
}

/** Manages real-time 3-agent orchestration state driven strictly by backend NDJSON events. */
export function useOrchestration() {
  const [state, setState] = useState<OrchestrationState>(INITIAL_STATE);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setState(INITIAL_STATE);
  }, []);

  const run = useCallback(
    async (request: OrchestratePlanRequest): Promise<OrchestratedPlanResponse | null> => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      setState({
        ...INITIAL_STATE,
        status: 'running',
        activeAgent: 'mastermind',
        stage: 'Connecting to orchestration pipeline',
        message: 'Sending validated event parameters to Mastermind.',
        progressPct: 5,
      });

      try {
        const data = await orchestratePlanApi(request, {
          signal: controller.signal,
          onEvent: (event) => {
            if (!controller.signal.aborted) {
              setState((curr) => applyEvent(curr, event));
            }
          },
        });
        if (controller.signal.aborted) return null;
        setState((curr) => ({
          ...curr,
          status: 'done',
          activeAgent: null,
          stage: data.review.passedCritical
            ? 'Validated & ready'
            : 'Critical validation issues remain',
          message: data.review.summary,
          progressPct: 100,
          mastermind: data.mastermind,
          workhorse: data.workhorse,
          reviews: data.history.length > 0 ? data.history : curr.reviews,
          result: data,
        }));
        return data;
      } catch (error) {
        if (controller.signal.aborted) return null;
        const message =
          error instanceof ApiError ? error.message : 'Orchestration failed. Please try again.';
        setState((curr) => ({
          ...curr,
          status: 'error',
          activeAgent: null,
          error: message,
        }));
        return null;
      } finally {
        if (controllerRef.current === controller) controllerRef.current = null;
      }
    },
    [],
  );

  return { state, run, cancel };
}
