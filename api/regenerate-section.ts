import {
  RegenerateSectionRequestSchema,
  type OrchestrationEvent,
  type RegenerateSectionRequest,
} from '../src/schemas/index.js';
import { regenerateSingleSection } from './_agents/orchestrator.js';
import { createHandler } from './_lib/http.js';

const MAX_REGENERATE_BODY_BYTES = 32 * 1024;

export default createHandler<RegenerateSectionRequest, OrchestrationEvent>({
  name: 'regenerate-section',
  input: RegenerateSectionRequestSchema,
  maxBodyBytes: MAX_REGENERATE_BODY_BYTES,
  async run(input, onEvent, signal) {
    return regenerateSingleSection(input, onEvent, signal);
  },
});
