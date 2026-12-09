# Testing

Every check runs offline using deterministic stubs for Gemini responses, without requiring a live `GEMINI_API_KEY`.

## Commands

| Script                  | Command                | What it runs                                     |
| ----------------------- | ---------------------- | ------------------------------------------------ |
| Format                  | `npm run format`       | Format codebase with Prettier                    |
| Format check            | `npm run format:check` | Verify formatting (`prettier --check .`)         |
| Typecheck + Lint + Unit | `npm run check`        | `tsc --noEmit`, `eslint .`, and `vitest run`     |
| Coverage                | `npm run coverage`     | `vitest run --coverage` (v8 provider)            |
| Production build        | `npm run build`        | `vite build` bundle output in `dist/`            |
| Browser E2E + axe       | `npm run e2e`          | Playwright Chromium tests against `vite preview` |

## Coverage thresholds

Configured in `vite.config.ts` across `src/**/*.{ts,tsx}` and `api/**/*.ts` (excluding `src/main.tsx` and `src/vite-env.d.ts`):

- **Lines**: `100%`
- **Statements**: `100%`
- **Functions**: `100%`
- **Branches**: `99%`

## Test suites

### Quality & schemas

- `tests/quality/hygiene.test.ts` — Static checks enforcing strict TypeScript/hygiene rules (no `any` / `as any` / `@ts-ignore`, no `dangerouslySetInnerHTML`, no `console.*` in `src/`, `.js` extensions on relative imports in `api/`, `src/schemas/`, and `src/engine/`, file length cap `<= 250` lines excluding `src/engine/presets.ts`, and static literal error tags in `api/`).
- `tests/schemas/schemas.test.ts` — Zod validation for event requests, schedule/budget/checklist structures, and multi-agent NDJSON event/control lines (`OrchestrationLineSchema`).

### Deterministic engine (`tests/engine/`)

- `budget.test.ts`, `money.test.ts`, `tradeoffs.test.ts` — INR formatting (`₹`), largest-remainder rounding (`largestRemainderRound`), strict total-budget reconciliation, category weights, and over-budget trade-off computation.
- `timeline.test.ts`, `compression.test.ts`, `checklist.test.ts` — Forward/backward schedule calculation, dependency delay propagation, near-date compression, and overdue detection.
- `calendar.test.ts`, `quotes.test.ts`, `insights.test.ts`, `advisor.test.ts`, `branches.test.ts` — `.ics` export with RFC 5545 UTF-8 octet line folding, vendor quotation effective-cost comparison, proactive insights, and local Q&A fallback.
- `validator.test.ts` — Deterministic Devil's Advocate checks (`auditSchedule`, `auditBudget`, `auditChecklist`, `auditDeliverables`, `reconcileBudgetAllocations`, `buildPlanFromOrchestration`).

### Backend & agent orchestration (`tests/api/`)

- `orchestrator.test.ts` — End-to-end tests for multi-agent orchestration and single-section regeneration:
  - Mastermind -> Workhorse -> Devil's Advocate happy path
  - Issue detection and targeted single-deliverable Workhorse revision loop (`1..7` deliverable subsets)
  - Bounded `MAX_REVISIONS` (`2`) enforcement when critical issues persist (`failed_critical`)
  - AI/model failure handling and client `AbortSignal` cancellation
- `handlers.test.ts`, `http-edge.test.ts`, `stream.test.ts` — POST-only guards, Origin verification, payload byte caps, malformed JSON rejection, per-IP rate limiting, and NDJSON streaming for `/api/orchestrate-plan`, `/api/regenerate-section`, and existing helper endpoints.
- `gemini.test.ts`, `cache.test.ts`, `store.test.ts`, `imports.test.ts` — Gemini model failover order, KV/in-memory response caching, fixed-window rate limits, and clean module imports.

### UI & accessibility (`tests/ui/` and `e2e/`)

- `state.test.ts`, `client.test.ts` — Local persistence, safe URL hash share encode/decode with size limit and non-destructive preview banner, and client NDJSON stream parsing.
- `flows.test.tsx`, `interactions.test.tsx`, `timeline.test.tsx`, `stream-and-panel.test.tsx`, `branches.test.tsx`, `edge-cases.test.tsx`, `theme.test.tsx` — React Testing Library flows covering Landing, Event Setup validation, live 3-agent streaming/cancellation/retry, warning draft inspection, 7-tab dashboard interactions, section regeneration, vendor quote analysis, checklist updates, and light/dark theme switching.
- `a11y.test.tsx` — `vitest-axe` automated WCAG 2.1 AA scans across Landing, Event Setup, Schedule, Budget (including over-budget state), Checklist (including delayed state), Vendors (comparison table), AI Assistant, Agent Review, and the Progress dialog.
- `e2e/app.spec.ts`, `e2e/screenshots.spec.ts` — Real Chromium Playwright journeys verifying form setup, mocked 3-agent collaboration with revision feedback, mobile and desktop responsive layouts, light/dark themes, strict CSP/security headers on `vite preview`, and `@axe-core/playwright` scans.

## CI workflow

`.github/workflows/ci.yml` defines two jobs:

1. `check` — Runs `npm ci`, `npm run format:check`, `npm run check`, `npm run coverage`, `npm run build`, and `npm audit --omit=dev --audit-level=high`.
2. `e2e` — Runs after `check` succeeds, installs Playwright Chromium, and executes `npm run e2e`.
