# Event Manager AI

Multi-agent event planning web application built with React, TypeScript, Vite, Tailwind CSS, Zod, Google Gemini (`@google/genai`), and Vercel Serverless Functions.

Users enter four event inputs — **Event type**, **Event date**, **Total budget (INR)**, and **Number of guests** — and three distinct AI agents collaborate server-side to plan, execute, audit, and revise a unified event schedule, INR budget split, and 6-stage task checklist before rendering an interactive planning dashboard.

## How the 3-agent system works

Orchestrated server-side in `api/_agents/orchestrator.ts` and streamed to the UI over newline-delimited JSON (`POST /api/orchestrate-plan`):

1. **Mastermind (`api/_agents/mastermind.ts`) — Planning Strategist**
   - Analyzes event type, date, guest count, and INR budget.
   - Identifies planning constraints, decomposes responsibilities into structured tasks assigned to Workhorse, defines expected schedule/budget/checklist structure, and sets validation criteria for Devil's Advocate.
2. **Workhorse (`api/_agents/workhorse.ts`) — Execution Specialist**
   - Receives Mastermind's blueprint (`runWorkhorseInitial`) and produces structured deliverables:
     - **Event Schedule**: Chronological, non-overlapping 24-hour `HH:MM` blocks with priorities and dependencies.
     - **Budget Split**: INR allocations adapted to the event type across relevant categories (`venue`, `catering`, `decor`, `photography`, `entertainment`, `invitations`, `transportation`, `logistics`, `misc`, `contingency`), deterministically reconciled (`reconcileBudgetAllocations`) via largest-remainder rounding so integer totals equal `totalBudget`.
     - **Task Checklist**: Actionable tasks across 6 stages (`initial_planning`, `preparation`, `arrangements`, `pre_event_verification`, `event_day`, `post_event`) with deadlines `<= eventDate`, responsible roles, and dependency links.
3. **Devil's Advocate (`api/_agents/devilsAdvocate.ts`) — Independent Quality Reviewer**
   - Combines **deterministic TypeScript validation** (`auditSchedule`, `auditBudget`, `auditChecklist` in `src/engine/`) with structured AI evaluation across schedule feasibility, INR arithmetic, checklist coverage/deadlines, and problem alignment.
   - **Bounded Return-Work Loop**: If critical issues are found, Devil's Advocate identifies affected deliverables (`schedule`, `budget`, `checklist`) and routes targeted fix instructions back to Workhorse (`runWorkhorseRevision`). Only affected sections are regenerated (`subsetSchemaFor`). Re-review repeats up to `MAX_REVISIONS` (`2`) attempts (`failed_critical` status if unresolved, never silently approving an invalid plan; `approved_with_warnings` if only advisory warnings remain).

Users can also regenerate an individual deliverable (`Schedule`, `Budget`, or `Checklist`) with custom feedback via `POST /api/regenerate-section`, running targeted Workhorse revision + Devil's Advocate validation.

## Supported scope & dashboard

- **8 event types**: `wedding`, `birthday`, `anniversary`, `corporate`, `conference`, `college`, `community`, and `custom` (with optional custom name, city, style notes, and category priorities).
- **Screens**:
  1. **Landing / Welcome (`LandingView`)** — Product overview, 3-agent explanation, and Start Planning / Resume controls.
  2. **Event Setup (`PlanSetup`)** — Validated form for the 4 core inputs plus optional natural-language AI intake parsing (`DescribeEvent`) and custom details.
  3. **Live Agent Execution (`AgentExecutionView`)** — Real-time NDJSON progress bar, per-agent thoughts, active model, collaboration log, cancellation, error retry, and warning review gate.
  4. **Connected Dashboard (`DashboardTabs`)** — 7 tabs:
     - `Schedule`: Event timeline, overlap checks, and Markdown export.
     - `Budget`: Total vs. allocated INR summary, proportional bar, interactive sliders with category locking, per-plate estimator, over-budget trade-offs, and AI trade-off explainer.
     - `Checklist`: 6-stage interactive checklist with completion tracking, delay simulation + downstream impact highlights, CSV & RFC 5545 `.ics` calendar export.
     - `Vendors`: Quotation parsing (`extract-quote`), side-by-side comparison, quote acceptance updating verified budget totals, and vendor task list.
     - `AI Assistant`: Rule-based insights, AI plan review, Q&A chat (`ask-planner`), and brainstorming ideas (`suggest-ideas`).
     - `Agent Review`: Mastermind strategy, constraints, Devil's Advocate audit findings, and revision pass history.
     - `Event setup`: Edit core event inputs without losing context.
  5. **Additional utilities**: Progress dialog (`ProgressPanel`), print summary (`PrintSummary`), dark/light theme toggle, and safe local/URL hash sharing (`src/state/share.ts`).

## Tech stack & project layout

- **Frontend**: React `^18.3.1`, TypeScript (strict), Vite `^8.3.5`, Tailwind CSS `^3.4.19`, Zod `^4.6.7`.
- **Backend / AI**: Vercel Serverless Functions (`api/`), `@google/genai` `^2.31.0` with server-side model failover (`api/_lib/model.ts`), Gemini JSON Schema simplification with strict Zod response parsing (`api/_lib/gemini.ts`), and response caching (`api/_lib/cache.ts`).
- **Testing & Quality**: Vitest `^5.0.5`, Testing Library, `vitest-axe`, Playwright + `@axe-core/playwright`, ESLint `^9.39.5` (`strictTypeChecked` + `jsx-a11y`), Prettier `^3.9.10`.

| Path | Role |
| --- | --- |
| `src/schemas/` | Shared Zod contracts (`base.ts`, `ai.ts`, `agents.ts`) |
| `src/engine/` | Deterministic INR math, schedule/budget/checklist audits, compression, `.ics` export, templates |
| `src/agents/` | Client orchestration stream hook (`useOrchestration.ts`) and section regeneration helper |
| `src/state/` | Reducer store (`planStore.ts`), `localStorage` persistence, URL hash share codec (`share.ts`) |
| `src/components/` | UI screens, accessible controls, charts, dialogs, and dashboard tabs |
| `api/_agents/` | Mastermind, Workhorse, Devil's Advocate, bounded orchestrator, and prompts |
| `api/_lib/` | Server-side Gemini client, failover/cooldowns, HTTP guards, cache, KV store adapter |
| `api/` | 8 Vercel serverless endpoints (`orchestrate-plan`, `regenerate-section`, `parse-intake`, `extract-quote`, `explain-tradeoffs`, `review-plan`, `ask-planner`, `suggest-ideas`) |

## Security & audit resolutions

Server-side protections enforced across `api/_lib/http.ts` and `vercel.json`:

- **Server-only secrets**: `GEMINI_API_KEY` (and optional numbered fallback keys `GEMINI_API_KEY_1`, `GEMINI_API_KEY_2`, `GEMINI_API_KEY_3`) are read strictly on the backend (`api/_lib/model.ts` / `api/_lib/gemini.ts`) with automatic key rotation when a key hits quota (`429`) or auth limits; never exposed to client bundles (`VITE_` prefixes forbidden by `tests/quality/hygiene.test.ts`); `.env` is excluded via `.gitignore`.
- **Dependency hygiene**: Production dependency `ws` updated to `8.23.1` (`npm audit --omit=dev` exits `0` with `0` vulnerabilities).
- **Request & output validation**: `POST`-only enforcement, `Origin` verification, body byte caps, per-IP rate limiting, Zod validation on requests and streamed AI JSON, and `<user_text>` prompt-injection delimiters.
- **Security headers**: Strict Content Security Policy (`script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), HSTS, COOP, `X-Frame-Options: DENY`, and `nosniff` configured in `vercel.json` and `vite.config.ts` preview server.

Addressed audit findings from [ANALYSIS.md](ANALYSIS.md):

1. Dark-mode contrast on the over-budget Options button uses accessible token contrast (`bg-warn text-on-accent`).
2. Accessible `aria-label` on the Progress dialog `<progress>` bar (`Plan readiness percent`).
3. Stream watchdog timeout bounded cleanly against an absolute attempt deadline (`attemptDeadline` in `api/_lib/model.ts`).
4. Share-link loader uses non-destructive preview mode (`sharedPreview`) with `Save to browser` / `Restore saved plan` actions so local plans are never silently overwritten.
5. Enforced URL hash encode/decode size limit (`MAX_SHARE_CHARS = 32_000`) in `src/state/share.ts`.
6. Accessible dialog semantics on `ProgressPanel` (`<div role="dialog" aria-modal="true">`, Escape key handling, focus restoration).
7. Keyboard/ARIA alignment (`hasTabPanel` gating `aria-controls`, matching form labels on delay inputs, `Tab` navigation no longer hijacked in `DescribeEvent`).
8. Request cancellation (`AbortController`) across new Q&A conversations, tab switches mid-orchestration, and active run cancellation.
9. Under-budget verified quote surplus (`verifiedSurplus`) tracked cleanly in `src/engine/budget.ts`.
10. Dev API middleware (`scripts/dev-api.ts`) body limit & KV env parity plus IST date computation (`todayIST`) in `api/parse-intake.ts`.
11. RFC 5545 `.ics` UTF-8 multi-byte safe octet folding in `src/engine/calendar.ts`.
12. Removed dead files (`src/components/RunSheet.tsx`, `public/vite.svg`), modularized template tables (`src/engine/templates.ts`) under 250 lines, and aligned docs with Event Manager AI.

## Setup, testing & Vercel deployment

### Environment variables

Copy `.env.example` to `.env` locally (never commit `.env`):

```env
GEMINI_API_KEY=your_gemini_api_key
# Optional numbered fallback keys when one key hits a rate/quota limit:
# GEMINI_API_KEY_1=
# GEMINI_API_KEY_2=
# GEMINI_API_KEY_3=
# Optional overrides:
# GEMINI_MODEL=
# KV_REST_API_URL=
# KV_REST_API_TOKEN=
```

### Local commands

```bash
npm ci
npm run dev           # Start Vite dev server with local /api middleware
npm run format:check  # Prettier formatting check
npm run check         # TypeScript + ESLint + Vitest unit/integration suite
npm run coverage      # Enforce 100% lines/statements/functions & >=99% branches
npm run build         # Build dist/ bundle
npm run e2e           # Playwright Chromium + axe E2E checks against vite preview
```

### Verification summary

- **Automated check suite (`npm run check`)**: 32 test files passed (477 tests), `0` TypeScript errors, `0` ESLint errors/warnings (AI calls mocked).
- **Coverage (`npm run coverage`)**: `100%` Statements, `100%` Functions, `100%` Lines, `99.06%` Branches.
- **Browser E2E & Accessibility (`npm run e2e`)**: 14 passed desktop & mobile Chromium specs including WCAG 2.1 AA `@axe-core/playwright` scans in light & dark themes (6 optional screenshot specs in `e2e/screenshots.spec.ts` skipped unless `SCREENSHOTS=1`).
- **Live Gemini API verification**: Executed end-to-end against Google Gemini (`gemini-3.1-flash-lite` & failover chain) covering Mastermind -> Workhorse -> Devil's Advocate orchestration, forced defect injection & targeted Workhorse revision, single-section regeneration, model failover, and missing/invalid API key & cancellation error handling.

### Deploying on Vercel

1. Push this directory (`cleb-planner/`) as the **root directory (`./`)** of your GitHub repository.
2. Import the repository into **Vercel** (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`).
3. Set **`GEMINI_API_KEY`** (and/or **`GEMINI_API_KEY_1`**, **`GEMINI_API_KEY_2`**, **`GEMINI_API_KEY_3`** for quota fallback) in **Vercel Project Settings -> Environment Variables** (plus optional `GEMINI_MODEL`, `KV_REST_API_URL`, `KV_REST_API_TOKEN`).
4. Deploy — Vercel automatically builds `dist/` and deploys all 8 serverless endpoints under `api/*.ts` with `vercel.json` headers and `60s` function duration.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/TESTING.md](docs/TESTING.md), [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), [SECURITY.md](SECURITY.md), and [CONTRIBUTING.md](CONTRIBUTING.md) for deeper guides.

### Known limitations

- Live multi-agent planning requires `GEMINI_API_KEY` configured server-side; unit and Playwright E2E suites mock AI responses offline.
- `npm audit --omit=dev` reports `0` production vulnerabilities; `npm audit` flags 8 dev-only advisories inside lint tooling (`eslint`, `typescript-eslint`).
- Server orchestration caps total execution at `55s` inside Vercel's `60s` serverless limit; upstream Gemini rate-limit bursts or multi-revision loops on slower models may still trigger `504 AI_TIMEOUT`.

## Hackathon evaluation criteria

**Impact classifications**

**Code Quality — High Impact**

How clean, readable, and well-structured the submitted code is.

**Security — Medium Impact**

Whether the code follows safe practices and avoids common vulnerabilities.

**Efficiency — Medium Impact**

How well the code utilizes resources like time and memory.

**Testing — Low Impact**

How easily the code can be tested, validated, and maintained over time.

**Problem Statement Alignment — High Impact**

This measures how accurately your submission targets the root challenge, user needs, and core objectives.

### Submission review criteria

Submissions will be reviewed on:

- Code Quality – structure, readability, maintainability
- Security – safe and responsible implementation
- Efficiency – optimal use of resources
- Testing – validation of functionality
- Accessibility – inclusive and usable design
- Problem Statement Alignment – relevance to the stated problem
