import {
  OrchestratePlanRequestSchema,
  type OrchestratePlanRequest,
  type OrchestrationEvent,
} from '../src/schemas/index.js';
import { orchestratePlan } from './_agents/orchestrator.js';
import { createHandler } from './_lib/http.js';

export default createHandler<OrchestratePlanRequest, OrchestrationEvent>({
  name: 'orchestrate-plan',
  input: OrchestratePlanRequestSchema,
  async run(input, onEvent, signal) {
    return orchestratePlan(input, onEvent, signal);
  },
});
