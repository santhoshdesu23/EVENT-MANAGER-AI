# Pranalika (`cleb-planner`) — Full-Stack Codebase Audit & Analysis

> **Scope & Audit Basis:** This report is based exclusively on direct inspection of every source, configuration, backend, schema, test, E2E, script, and documentation file inside `cleb-planner/` as well as `package-lock.json` metadata. No existing source or configuration file was modified during this audit.

---

## 1. Website Overview

### What It Is

**Pranalika** (package name `pranalika` in `package.json`, UI branding `Pranalika · OS` in `src/components/Header.tsx` and `src/lib/branding.ts`) is a single-page web application (SPA) combining an interactive celebration-planning dashboard with a deterministic calculation engine and a server-side GenAI planning assistant.

### Purpose & Target Users

- **Purpose:** Replace fragmented spreadsheets, WhatsApp quote threads, and manual date tracking with a single connected `Plan` data model (`src/schemas/base.ts`) where changes to guest counts, category allocations, vendor quotations, or task delays deterministically recalculate budget status, timelines, over-budget options, and prioritized planning insights in real time in the browser.
- **Target Users:** Indian families and event organizers planning celebrations across four supported occasion types (`OCCASIONS` in `src/schemas/base.ts` and `src/engine/presets.ts`):
  1. **Wedding** (`wedding`)
  2. **Kid's birthday** (`kids_birthday`)
  3. **Milestone birthday / anniversary** (`milestone`)
  4. **Community festival** (`community`)
- **Domain & Cultural Tailoring:** Formats and parses Indian Rupee (`₹`, lakh/crore) amounts (`src/engine/money.ts`), uses `lang="en-IN"` (`index.html`), adapts category labels per occasion (`src/engine/presets.ts`), includes day-of run sheets tailored to Indian celebrations (`src/engine/runsheet.ts`), and supports English and Hinglish queries in the assistant (`api/_lib/prompts.ts`, `src/engine/advisor.ts`).

### Main User Flow

1. **Event Intake (`src/components/PlanSetup.tsx` & `DescribeEvent.tsx`):**
   - Users either describe their event in free text (calling `POST /api/parse-intake` to populate the form) or manually fill the six essentials: occasion, total budget (forgiving rupee parser via `parseINR`), guest count, event date, plus optional vibe/style and priority categories (`PlanExtras.tsx`).
2. **Plan Creation (`src/engine/plan.ts` & `src/state/planStore.ts`):**
   - Submitting validates inputs via `IntakeSchema` (`src/schemas/base.ts`), runs `createPlan` (allocating budget with `1.25x` priority weights, `10%` fixed contingency, and largest-remainder rounding, plus occasion task templates), persists to `localStorage` (`pranalika.plan.v1`), moves focus to `#plan-title` (`PlanMasthead.tsx`), and navigates to the **Budget** tab (`src/App.tsx`).
3. **Always-On Planning Assistant (`src/components/AssistantPanel.tsx` & `AskPlanner.tsx`):**
   - Sits above the tab panel once a plan exists, displaying ranked deterministic insights (`planInsights` in `src/engine/insights.ts`) with deep-links to relevant tabs, an optional Gemini executive review (`POST /api/review-plan`), and conversational Q&A (`POST /api/ask-planner`, falling back to deterministic `localAnswer` in `src/engine/advisor.ts` when AI is unavailable).
4. **Budget & Trade-offs (`src/components/BudgetTab.tsx`, `CategoryRow.tsx`, `TradeoffPanel.tsx`):**
   - Users drag sliders or enter category rupee amounts (with per-category lock toggles and live proportional redistribution across unlocked categories via `redistribute`), update guests/total budget/per-plate estimates, and inspect `AllocationBar.tsx`. When spending exceeds allocations, a sticky alert banner and up to 3 explicit trade-off options (`reduce_guests`, `trim_flexible`, `use_contingency` via `generateOverBudgetOptions`) appear, with optional plain-language AI explanations (`POST /api/explain-tradeoffs`).
5. **Timeline & Day-Of Execution (`src/components/TimelineTab.tsx`, `TaskRow.tsx`, `RunSheet.tsx`):**
   - Tasks are topologically ordered (`src/engine/timeline.ts`), grouped into 5 time phases (`phaseFor`), and automatically compressed if the event is closer than the longest lead time (`src/engine/compression.ts`). Users assign owners, mark tasks done or delayed (highlighting downstream dependent tasks via `affectedByDelays`), view the day-of `RunSheet`, and export an `.ics` calendar file (`src/engine/calendar.ts`).
6. **Vendors & Quote Comparison (`src/components/VendorsTab.tsx`, `VendorChecklist.tsx`, `QuoteAnalyzer.tsx`, `QuoteResult.tsx`, `QuoteComparison.tsx`):**
   - Users track outreach status per bookable category, paste raw vendor messages for Gemini extraction (`POST /api/extract-quote`), review risk flags (`compareQuote`) and generated follow-up inquiry drafts (`inquiryDraft`), and save/compare/accept up to 3 quotes per category (`MAX_QUOTES_PER_CATEGORY = 3`).
7. **Ideas, Progress, Sharing, and Print (`IdeasPanel.tsx`, `ProgressPanel.tsx`, `Header.tsx`, `PrintSummary.tsx`):**
   - Users generate occasion-tuned non-priced ideas (`POST /api/suggest-ideas`), monitor overall readiness in the header and slide-out progress drawer, copy `#plan=<base64url>` share links (`src/state/share.ts`), print a formatted summary (`window.print()`), toggle light/dark mode (`src/lib/theme.ts`), or reset the plan.

---

## 2. Tech Stack and Specifications

### Languages, Frameworks, and Exact Versions

All versions below come directly from `cleb-planner/package.json` and `cleb-planner/package-lock.json`:

| Category                | Package                                                      | Declared Range (`package.json`)              | Locked Version (`package-lock.json`)     |
| ----------------------- | ------------------------------------------------------------ | -------------------------------------------- | ---------------------------------------- |
| UI Framework            | `react`                                                      | `^18.3.1`                                    | `18.3.1`                                 |
| UI Renderer             | `react-dom`                                                  | `^18.3.1`                                    | `18.3.1`                                 |
| Schema Validation       | `zod`                                                        | `^4.6.7`                                     | `4.6.7`                                  |
| GenAI SDK (Server)      | `@google/genai`                                              | `^2.31.0`                                    | `2.31.0`                                 |
| Language                | `typescript`                                                 | `^6.0.3`                                     | `6.0.3`                                  |
| Build Tool / Dev Server | `vite`                                                       | `^8.3.5`                                     | `8.3.5`                                  |
| React Vite Plugin       | `@vitejs/plugin-react`                                       | `^6.1.2`                                     | `6.1.2`                                  |
| CSS Framework           | `tailwindcss`                                                | `^3.4.19`                                    | `3.4.19`                                 |
| CSS Processing          | `postcss`                                                    | `^8.5.31`                                    | `8.5.31`                                 |
| CSS Vendor Prefixes     | `autoprefixer`                                               | `^10.6.1`                                    | `10.6.1`                                 |
| Unit/Integration Test   | `vitest`                                                     | `^5.0.5`                                     | `5.0.5`                                  |
| Coverage Provider       | `@vitest/coverage-v8`                                        | `^5.0.5`                                     | `5.0.5`                                  |
| DOM Environment         | `jsdom`                                                      | `^29.1.1`                                    | `29.1.1`                                 |
| React Testing           | `@testing-library/react`                                     | `^16.3.3`                                    | `16.3.3`                                 |
| DOM Assertions          | `@testing-library/jest-dom`                                  | `^7.0.1`                                     | `7.0.1`                                  |
| User Interaction Sim    | `@testing-library/user-event`                                | `^14.6.8`                                    | `14.6.8`                                 |
| Unit A11y Audits        | `vitest-axe`                                                 | `^0.1.0`                                     | `0.1.0`                                  |
| E2E Browser Testing     | `@playwright/test`                                           | `^1.64.1`                                    | `1.64.1`                                 |
| E2E A11y Audits         | `@axe-core/playwright`                                       | `^4.14.0`                                    | `4.14.0`                                 |
| Linter                  | `eslint`                                                     | `^9.39.5`                                    | `9.39.5`                                 |
| ESLint Core / TS        | `@eslint/js` / `typescript-eslint`                           | `^9.39.5` / `^8.72.0`                        | `9.39.5` / `8.72.0`                      |
| ESLint A11y / Hooks     | `eslint-plugin-jsx-a11y` / `eslint-plugin-react-hooks`       | `^6.10.2` / `^7.1.1`                         | `6.10.2` / `7.1.1`                       |
| Formatter               | `prettier`                                                   | `^3.9.10`                                    | `3.9.10`                                 |
| Globals / Types         | `globals`, `@types/node`, `@types/react`, `@types/react-dom` | `^17.13.0`, `^26.6.5`, `^18.3.31`, `^18.3.7` | `17.13.0`, `26.6.5`, `18.3.31`, `18.3.7` |

### Build Tools, Package Manager, and Scripts

- **Runtime / Package Manager:** Node.js `>=20` (`engines.node` in `package.json`; CI uses Node `22` in `.github/workflows/ci.yml`), ES modules (`"type": "module"`), `npm` with `package-lock.json` (`lockfileVersion: 3`).
- **Build Pipeline (`vite.config.ts`, `tsconfig.json`, `postcss.config.js`, `tailwind.config.js`):**
  - TypeScript strict checking (`strict: true`, `noUncheckedIndexedAccess: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `allowImportingTsExtensions: true`, `noEmit: true`).
  - Vite builds `es2022` bundles with `sourcemap: false`, includes custom `devApi()` middleware (`scripts/dev-api.ts`) during `vite` serve, and injects production security headers from `vercel.json` during `vite preview`.
- **npm Scripts (`package.json`):**
  - `dev`: `vite` (serves UI and `/api/*` via `devApi` middleware)
  - `build`: `tsc --noEmit && vite build`
  - `preview`: `vite preview`
  - `typecheck`: `tsc --noEmit`
  - `lint`: `eslint .`
  - `format` / `format:check`: `prettier --write .` / `prettier --check .`
  - `test`: `vitest run`
  - `coverage`: `vitest run --coverage` (enforces 100% lines, statements, functions; 99% branches)
  - `check`: `npm run typecheck && npm run lint && npm run test`
  - `e2e`: `playwright test`

### Backend, Database, APIs, and Third-Party Services

- **Database & Auth:** None. There is no user authentication or server-side database; plans reside in client `localStorage` (`pranalika.plan.v1`) and URL hash share links (`#plan=...`).
- **Backend Architecture (`api/` & `api/_lib/`):** Six Vercel Serverless Functions executing as native Node ESM, wrapped by `createHandler` (`api/_lib/http.ts`).
- **Third-Party AI (`api/_lib/model.ts`, `api/_lib/gemini.ts`):** `@google/genai` (`GoogleGenAI.models.generateContentStream`) running in `application/json` mode with Zod-derived `responseJsonSchema`, `temperature: 0.4`, thought summaries (`includeThoughts: true`), and automatic failover across `DEFAULT_CHAIN` (`gemini-4-argon`, `gemini-3.6-flash`, `gemini-3.5-flash`, `gemini-3-flash-preview`, `gemini-2.5-flash`, `gemini-3.1-flash-lite`, `gemini-2.5-flash-lite`) with cooldowns (`COOLDOWN_MS`) and watchdogs (`FIRST_CHUNK_TIMEOUT_MS = 5000`, `IDLE_TIMEOUT_MS = 10000`, `MODEL_TIMEOUT_MS = 30000`).
- **Optional Shared Cache / Rate-Limit Store (`api/_lib/store.ts`):** Direct HTTP `POST /pipeline` REST client (no Redis SDK, `STORE_TIMEOUT_MS = 1500`) targeting Upstash Redis / Vercel KV for cross-instance IP rate limiting (`INCR` + `EXPIRE`) and 10-minute AI response caching (`SET EX` / `GET`). Falls back to bounded in-memory Maps (`api/_lib/cache.ts`, `api/_lib/http.ts`) when unconfigured or unreachable.

### Hosting, Deployment Setup, and Environment Variables

- **Hosting (`vercel.json`, `docs/DEPLOYMENT.md`):** Vercel (`"framework": "vite"`), static output in `dist/`, serverless functions `api/*.ts` with `"maxDuration": 60`, and strict security headers on `/(.*)` (`Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, `Cross-Origin-Opener-Policy`, `Referrer-Policy`, `Permissions-Policy`).
- **CI/CD (`.github/workflows/ci.yml`):** GitHub Actions (`push` to `main` and `pull_request`) running `format:check`, `check`, `coverage`, `build`, `npm audit --omit=dev --audit-level=high`, followed by Playwright E2E (`desktop` Chrome + `mobile` Pixel 7).
- **Environment Variables (`.env.example`, `api/_lib/model.ts`, `api/_lib/store.ts`, `scripts/dev-api.ts`):**

| Variable                                         | Scope       | Required     | Purpose                                                   |
| ------------------------------------------------ | ----------- | ------------ | --------------------------------------------------------- |
| `GEMINI_API_KEY`                                 | Server only | Yes (for AI) | Google AI Studio key read in `api/_lib/model.ts`          |
| `GEMINI_MODEL`                                   | Server only | No           | Comma-separated model list prepended to `DEFAULT_CHAIN`   |
| `KV_REST_API_URL` / `UPSTASH_REDIS_REST_URL`     | Server only | No           | Upstash Redis REST endpoint for shared cache & rate limit |
| `KV_REST_API_TOKEN` / `UPSTASH_REDIS_REST_TOKEN` | Server only | No           | Bearer token for Upstash Redis REST endpoint              |

---

## 3. Project Structure

### Folder Tree (`cleb-planner/`)

```text
cleb-planner/
├── .github/workflows/ci.yml      # GitHub Actions CI: format, check, coverage, build, audit, Playwright E2E
├── api/                          # Vercel serverless endpoints (POST /api/*)
│   ├── _lib/
│   │   ├── cache.ts              # Bounded (200-entry) in-memory 10-min TTL response cache
│   │   ├── gemini.ts             # Zod-to-JSON-Schema conversion & validated JSON model wrapper
│   │   ├── http.ts               # Shared handler pipeline: origin, method, content-type, size, rate limit, NDJSON stream
│   │   ├── model.ts              # @google/genai streaming client, model failover chain, cooldowns, watchdogs
│   │   ├── prompts.ts            # System prompts, injection guard rules, and <user_text> wrapper
│   │   └── store.ts              # Optional Upstash/Vercel KV REST pipeline client (rate limit & shared cache)
│   ├── ask-planner.ts            # POST /api/ask-planner handler
│   ├── explain-tradeoffs.ts      # POST /api/explain-tradeoffs handler
│   ├── extract-quote.ts          # POST /api/extract-quote handler
│   ├── parse-intake.ts           # POST /api/parse-intake handler
│   ├── review-plan.ts            # POST /api/review-plan handler
│   └── suggest-ideas.ts          # POST /api/suggest-ideas handler
├── docs/
│   ├── screenshots/              # README visual screenshots (light assistant, dark timeline, mobile budget)
│   ├── ACCESSIBILITY.md          # WCAG 2.1 AA design and testing checklist
│   ├── ARCHITECTURE.md           # Layer responsibilities, algorithms, and AI lifecycle overview
│   ├── DEPLOYMENT.md             # Vercel deployment and verification curl commands
│   └── TESTING.md                # Test suite breakdown and coverage documentation
├── e2e/
│   ├── app.spec.ts               # Playwright E2E flows, CSP checks, overflow checks, light/dark axe scans
│   └── screenshots.spec.ts       # Opt-in (SCREENSHOTS=1) screenshot generator
├── public/
│   ├── favicon.svg               # SVG app icon referenced by index.html
│   ├── theme-init.js             # Pre-first-paint inline-free script setting <html data-theme>
│   └── vite.svg                  # Unused duplicate of favicon.svg
├── scripts/
│   └── dev-api.ts                # Vite dev server middleware loading and executing /api/*.ts locally
├── src/
│   ├── components/
│   │   ├── AllocationBar.tsx     # Accessible SVG stacked split bar and category legend
│   │   ├── AskPlanner.tsx        # Multi-turn Q&A chat UI with suggested chips and local fallback
│   │   ├── AssistantPanel.tsx    # Ranked engine insights display, AI executive review trigger, embeds AskPlanner
│   │   ├── BudgetTab.tsx         # Budget overview cards, sticky status banner, sliders, guest/total/per-plate inputs
│   │   ├── CategoryRow.tsx       # Memoized row per category: range slider, lock button, forgiving INR text input
│   │   ├── DescribeEvent.tsx     # Free-text event intake card with Tab-example shortcut and AI fill
│   │   ├── ErrorSummary.tsx      # Focus-taking GOV.UK-style form validation summary linking to invalid fields
│   │   ├── Header.tsx            # Sticky sidebar / mobile top bar: brand, theme toggle, ARIA tablist, readiness, share/print/reset
│   │   ├── Icon.tsx              # Consistent inline SVG outline icon set and BrandMark
│   │   ├── IdeasPanel.tsx        # Lazy-loaded AI celebration themes, activities, food style, invitation line
│   │   ├── PlanExtras.tsx        # Collapsible optional vibe input and priority category checkboxes
│   │   ├── PlanMasthead.tsx      # Summary header card above tabs (occasion, countdown, theme, guests, budget, date)
│   │   ├── PlanSetup.tsx         # Intake page combining hero banner, DescribeEvent, and essentials form
│   │   ├── PrintSummary.tsx      # Print-only (@media print) one-page executive summary
│   │   ├── ProgressPanel.tsx     # Floating progress pill and slide-out vendor/task overview drawer
│   │   ├── QuoteAnalyzer.tsx     # Vendor quote category selector, textarea, AI extraction trigger, and save flow
│   │   ├── QuoteComparison.tsx   # Side-by-side category quote comparison tables with accept/remove actions
│   │   ├── QuoteFacts.tsx        # Structured table rendering extracted quote fields & effective cost
│   │   ├── QuoteResult.tsx       # Extracted quote view: facts, warning flags, inquiry draft copy, save/accept actions
│   │   ├── RunSheet.tsx          # Day-of suggested schedule table per occasion
│   │   ├── TaskRow.tsx           # Timeline task item: status toggle, assignee input, delay editor, dependency/risk badges
│   │   ├── ThinkingTrace.tsx     # Live AI elapsed timer, streaming thought summaries, model attribution meta
│   │   ├── TimelineTab.tsx       # Phase-grouped schedule view, compression notice, .ics calendar download, RunSheet
│   │   ├── Toast.tsx             # Auto-dismissing (8s) aria-live budget rebalancing diff toast
│   │   ├── VendorsTab.tsx        # Lazy-loaded container combining VendorChecklist, QuoteAnalyzer, QuoteComparison
│   │   └── ui.tsx                # Shared Field, EstimateBadge, AiLoading, AiError, EmptyState, Confirm primitives
│   ├── engine/
│   │   ├── advisor.ts            # Engine facts builder (planFacts) and English/Hinglish local fallback (localAnswer)
│   │   ├── budget.ts             # Allocation, proportional redistribution, guest scaling, categoryNeeds, budgetStatus
│   │   ├── calendar.ts           # RFC 5545 .ics calendar generator with text escaping and 74-char line folding
│   │   ├── checklist.ts          # Per-occasion vendor checklist status derivation and contacted toggle
│   │   ├── compression.ts        # Proportional lead/duration scaling when event is closer than default span
│   │   ├── dates.ts              # UTC day arithmetic, ISO date validation, formatting
│   │   ├── index.ts              # Barrel re-exports for pure engine modules
│   │   ├── insights.ts           # Deterministic cross-domain ranking engine (budget, timeline, quotes, buffer)
│   │   ├── money.ts              # en-IN formatting, lakh/crore display, largest-remainder apportioning, parseINR
│   │   ├── plan.ts               # Plan initialization (createPlan), guest parser, budgetTier, planReadiness
│   │   ├── presets.ts            # Occasion labels, allocation percentages, category overrides, task templates
│   │   ├── quotes.ts             # Effective cost, 6 quote flags, missing fields, WhatsApp inquiry draft, quote CRUD
│   │   ├── runsheet.ts           # Occasion-specific day-of timeline templates
│   │   ├── timeline.ts           # Topological sort, cycle/unknown-dep detection, delay propagation, phase grouping
│   │   └── tradeoffs.ts          # Over-budget resolution generators (reduce_guests, trim_flexible, use_contingency)
│   ├── lib/
│   │   ├── api.ts                # Typed fetch wrapper with 40s timeout, AbortSignal cancellation, NDJSON stream parser
│   │   ├── branding.ts           # Static brand constants (mostly unused except BRAND.name)
│   │   ├── download.ts           # CSP-safe Blob URL file download helper
│   │   ├── format.ts             # Date formatting and budget diff formatting helpers
│   │   ├── id.ts                 # Local unique ID generator (crypto.randomUUID + counter)
│   │   ├── theme.ts              # Light/dark theme state hook synced to <html data-theme> and localStorage
│   │   ├── today.ts              # Local YYYY-MM-DD helper injected at app boundary
│   │   ├── useAiCall.ts          # React hook managing loading/error/done state, streaming thoughts, and aborts
│   │   └── useSyncedText.ts      # Render-time synced text input hook for external state overrides
│   ├── schemas/
│   │   ├── ai.ts                 # Zod schemas for all 6 AI endpoints' requests, outputs, and NDJSON stream events
│   │   ├── base.ts               # Core domain Zod schemas (Plan, Intake, Task, Quote, Allocation, Occasion, Category)
│   │   └── index.ts              # Re-exports schemas using .js extensions for Node ESM compatibility
│   ├── state/
│   │   ├── planStore.ts          # Reducer store, localStorage autosave, initial share/storage loader
│   │   ├── share.ts              # Base64url UTF-8 encode/decode with 32,000-char cap and #plan= prefix
│   │   └── validate.ts           # Structural plan invariants (sum === totalBudget, unique IDs, acyclic tasks)
│   ├── App.tsx                   # Top-level app shell, tab routing, pointer-hold stabilization, lazy Suspense tabs
│   ├── index.css                 # Tailwind directives, light/dark RGB tokens, high-contrast/forced-colors/print CSS
│   ├── main.tsx                  # React 18 createRoot entrypoint
│   └── vite-env.d.ts             # Vite client type reference
├── tests/                        # 30 Vitest test files across api/, engine/, quality/, schemas/, and ui/
├── index.html                    # SPA shell with lang="en-IN", meta description, theme-init script
├── package.json / package-lock.json
├── eslint.config.js / tsconfig.json / tailwind.config.js / postcss.config.js
├── vite.config.ts / vitest.setup.ts / playwright.config.ts / vercel.json
└── README.md / SECURITY.md / CONTRIBUTING.md
```

### Pages, Routes, and API Endpoints

- **Frontend Routes:** Single HTML entry (`/` in `index.html`) rendering a state-driven 4-tab interface inside `src/App.tsx` (`setup`, `budget`, `timeline`, `vendors`), plus optional URL hash state `#plan=<base64url>` (`src/state/share.ts`).
- **Backend Endpoints (`api/*.ts`):**
  1. `POST /api/parse-intake` (`api/parse-intake.ts`)
  2. `POST /api/extract-quote` (`api/extract-quote.ts`)
  3. `POST /api/explain-tradeoffs` (`api/explain-tradeoffs.ts`)
  4. `POST /api/suggest-ideas` (`api/suggest-ideas.ts`)
  5. `POST /api/review-plan` (`api/review-plan.ts`)
  6. `POST /api/ask-planner` (`api/ask-planner.ts`)

### Module Connections

- **`src/schemas/*`** acts as the shared contract imported by client UI (`src/components/*`), client HTTP (`src/lib/api.ts`), state store (`src/state/*`), pure engine (`src/engine/*`), and serverless handlers (`api/*.ts`).
- **`src/state/planStore.ts`** wraps a React `useReducer` whose actions delegate every calculation directly to `src/engine/*` and auto-save to `localStorage`.
- **`src/App.tsx`** stabilizes `AssistantPanel` during slider drags (`grabbed` pointer capture on `<input type="range">`), passes `today` into pure components/engine calls, and lazy-loads `VendorsTab` and `IdeasPanel`.
- **`src/lib/api.ts` & `src/lib/useAiCall.ts`** call same-origin `/api/*` endpoints with `Accept: application/x-ndjson, application/json` and stream thought events into `ThinkingTrace.tsx`.

---

## 4. Features

### User-Facing Features

| Feature                                  | Details & Implementation                                                                                                                                                                                                                        | Key Files                                                                                                    |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **AI Natural-Language Intake**           | Free-text event box (`maxLength=1000`), `Tab` example autocomplete, extracts occasion, budget, guests, date, vibe, non-negotiables                                                                                                              | `DescribeEvent.tsx`, `PlanSetup.tsx`, `api/parse-intake.ts`                                                  |
| **Forgiving Indian Rupee Parser**        | Parses `"8 lakh"`, `"8L"`, `"8,00,000"`, `"₹800000"`, `"8.5 lac"`, `"2 crore"`, `"45k"` into integer rupees and formats in `en-IN` lakh/crore                                                                                                   | `src/engine/money.ts`, `PlanSetup.tsx`, `BudgetTab.tsx`, `CategoryRow.tsx`                                   |
| **Occasion Presets & Priorities**        | 4 presets with distinct splits, task templates, day-of run sheets, vendor hints, and category labels; priority choices boost weight `×1.25`                                                                                                     | `src/engine/presets.ts`, `src/engine/budget.ts`, `PlanExtras.tsx`                                            |
| **Live Budget Redistribution & Locks**   | Sliders (dynamic step `1`, `100`, or `1000`) and inputs spread changes proportionally over unlocked categories; auto-capping + diff `Toast`                                                                                                     | `BudgetTab.tsx`, `CategoryRow.tsx`, `src/engine/budget.ts`, `Toast.tsx`                                      |
| **Guest Impact & Over-Budget Options**   | Live per-plate catering shortfall calculation; up to 3 explicit options (`reduce_guests` capped <25%, `trim_flexible` capped at 40% per category, `use_contingency`) + optional AI explanation                                                  | `src/engine/budget.ts`, `src/engine/tradeoffs.ts`, `TradeoffPanel.tsx`                                       |
| **Dependency Timeline & Compression**    | Topological scheduling, cycle detection, 5 phases, proportional lead/duration scaling when event is closer than default span, live delay propagation, family assignees                                                                          | `src/engine/timeline.ts`, `src/engine/compression.ts`, `TimelineTab.tsx`, `TaskRow.tsx`                      |
| **Day-Of Run Sheet & `.ics` Export**     | Time-ordered day-of protocol per occasion; RFC 5545 `.ics` download for event day + all open tasks on effective dates                                                                                                                           | `RunSheet.tsx`, `src/engine/runsheet.ts`, `src/engine/calendar.ts`, `src/lib/download.ts`                    |
| **Vendor Checklist & Quote Analysis**    | 4-state vendor status (`not_started`, `contacted`, `quote_received`, `quote_accepted`), AI quote extraction (`6000`-char cap), 6 risk flags, missing-field inquiry draft with clipboard copy, up to 3 quotes compared side-by-side per category | `VendorChecklist.tsx`, `QuoteAnalyzer.tsx`, `QuoteResult.tsx`, `QuoteComparison.tsx`, `src/engine/quotes.ts` |
| **Planning Assistant & AI Chat**         | Ranked cross-domain insights (`critical`, `warning`, `suggestion`) with tab jump buttons, AI executive plan review, multi-turn chat (`history <= 8`) with built-in deterministic fallback (`localAnswer`)                                       | `AssistantPanel.tsx`, `AskPlanner.tsx`, `src/engine/insights.ts`, `src/engine/advisor.ts`                    |
| **AI Celebration Ideas**                 | Lazy-loaded ideas panel generating themes, activities, food styles, personal touches, and `[names]/[date]/[venue]` invitation line (no prices)                                                                                                  | `IdeasPanel.tsx`, `api/suggest-ideas.ts`                                                                     |
| **Live AI Thinking Panel**               | Streams Gemini thought summaries (`MAX_THOUGHTS = 12`) with elapsed timer while running; collapses reasoning + answering model label below result                                                                                               | `ThinkingTrace.tsx`, `src/lib/useAiCall.ts`                                                                  |
| **Share Links, Print & Progress Drawer** | Base64url `#plan=` URL sharing with clipboard fallback, one-page `@media print` summary, global progress drawer, inline `Confirm` dialogs                                                                                                       | `Header.tsx`, `ProgressPanel.tsx`, `PrintSummary.tsx`, `src/state/share.ts`                                  |
| **Dark Mode & High Contrast**            | Light/dark theme tokens in `index.css`, persisted to `pranalika.theme`, pre-paint init in `public/theme-init.js`                                                                                                                                | `src/index.css`, `src/lib/theme.ts`, `public/theme-init.js`                                                  |

### Backend Features (`api/` & `api/_lib/`)

- **Uniform Request Guard Pipeline (`createHandler` in `api/_lib/http.ts`):**
  - `Cache-Control: no-store` on all responses.
  - `POST`-only enforcement (`405 METHOD_NOT_ALLOWED` with `Allow: POST`).
  - Strict same-origin check comparing `Origin` host against `x-forwarded-host` / `host` (`403 FORBIDDEN_ORIGIN`).
  - `application/json` `Content-Type` enforcement (`415 UNSUPPORTED_MEDIA_TYPE`).
  - Per-IP rate limiting (`RATE_LIMIT_MAX = 20` per `RATE_LIMIT_WINDOW_MS = 300_000`, `429 RATE_LIMITED` with `Retry-After: 300`), preferring `x-vercel-forwarded-for` / `x-real-ip` over `x-forwarded-for`.
  - Declared `Content-Length` + measured serialized byte check (`MAX_BODY_BYTES = 8 * 1024`, `413 PAYLOAD_TOO_LARGE`).
  - Zod schema validation on request bodies (`400 INVALID_INPUT`).
- **Dual-Layer Caching (`api/_lib/cache.ts`, `api/_lib/store.ts`, `api/_lib/http.ts`):**
  - Checks in-memory LRU/FIFO cache (`200` entries, `10` min TTL), then optional Upstash Redis REST using SHA-256 hashed keys (`pranalika:cache:<sha256>`). Serves cache hits with `X-Cache: HIT`.
- **Streaming NDJSON + Model Failover (`api/_lib/http.ts`, `api/_lib/model.ts`, `api/_lib/gemini.ts`):**
  - Streams `thought`, `model`, and final validated `result` or `error` lines when `Accept` includes `application/x-ndjson`.
  - Enforces strict JSON Schema output via `z.toJSONSchema` (stripping `$schema`) and re-validates output with Zod (`502 AI_RESPONSE_INVALID` on mismatch).
  - Prompt-injection hardening (`wrapUserText` strips `</?user_text>` tags and instructs Gemini in `GUARD` to treat user text strictly as data and never fabricate prices, vendors, or dates).
  - Fixed non-leaking error codes (`ErrorCode`), never returning stack traces or user text.

### Responsiveness, SEO, Accessibility, and Performance

- **Responsiveness:** Mobile-first Tailwind grid/flex layouts (`Header` renders as top bar on mobile and sticky left sidebar `md:w-64 lg:w-72` on `md+`), responsive grids in `PlanSetup`, `BudgetTab`, `TradeoffPanel`, `IdeasPanel`, horizontal scroll wrapper `overflow-x-auto` around `QuoteComparison` tables (`min-w-[28rem]`).
- **SEO Setup:** Minimal SPA head in `index.html` with `lang="en-IN"`, `<title>`, and `<meta name="description">`; no SSR, `robots.txt`, `sitemap.xml`, canonical link, or Open Graph/social meta tags.
- **Accessibility:** Skip link (`Skip to main content`), `banner`/`main`/`complementary` landmarks, WAI-ARIA `tablist` with roving `tabIndex` and Left/Right/Up/Down/Home/End keyboard handling (`src/App.tsx`), GOV.UK-style `ErrorSummary` (`ErrorSummary.tsx`), `aria-live` polite/assertive status regions and `role="log"` chat history, text+icon badges (not color alone), `min-h-11 min-w-11` hit targets, `prefers-reduced-motion`, `prefers-contrast: more`, and `forced-colors` rules (`src/index.css`). (Specific gaps noted in Section 5.)
- **Performance:** Zero heavy UI/icon libraries, zero web font downloads, React `lazy()` + `Suspense` code-splitting for `VendorsTab` and `IdeasPanel` (`src/App.tsx`), `useMemo` on expensive engine derivations, `React.memo` on `CategoryRow` and `PrintSummary`, request cancellation via `AbortController` (`src/lib/useAiCall.ts`), and 10-minute server-side AI caching.

---

## 5. Quality and Risks

### Bugs, Edge Cases, and Unused Code

1. **[High] Dark-Mode Contrast Failure on Over-Budget "Options" Button (`src/components/BudgetTab.tsx:103`, `src/index.css:48`):**
   - `BudgetTab.tsx` renders `<button ... className="btn-primary ... bg-warn text-white ...">Options</button>`. In dark mode (`src/index.css:48`), `--warn` is `254 163 163` (`#fea3a3`). White text (`#ffffff`) on `#fea3a3` produces roughly a **1.9:1** contrast ratio, failing WCAG 2.1 AA (`4.5:1`).
   - Why tests missed it: `tests/ui/theme.test.tsx:81-99` checks `warn` on `card`/`paper`/`warn-soft` and `on-accent` on `accent`, not `white` on `warn`; `e2e/app.spec.ts:107-121` only runs axe in dark mode on the default within-budget plan.
2. **[High] Missing Accessible Name on Progress Drawer `<progress>` (`src/components/ProgressPanel.tsx:101-105`):**
   - Unlike `Header.tsx:139` (which sets `aria-label="Plan readiness percent"`), the `<progress>` element in `ProgressPanel.tsx` has no `aria-label` or `aria-labelledby`. Missed in `e2e/app.spec.ts` because the drawer starts closed (`hidden`).
3. **[Medium] Streaming Timeout Bypass Under Slow Trickling Chunks (`api/_lib/model.ts:97-150`):**
   - `attempt()` receives a fixed `budgetMs` (`remaining`) and clamps each idle timer via `Math.min(ms, budgetMs)` (`model.ts:116`) instead of subtracting elapsed time from the attempt's deadline (`deadline - Date.now()`). If a model streams at least one chunk every `< 10 s` (`IDLE_TIMEOUT_MS`), each `arm(IDLE_TIMEOUT_MS)` resets another 10 s window, allowing a single slow model to run past `MODEL_TIMEOUT_MS` (`30 s`) until Vercel terminates the function at `60 s`.
4. **[Medium] Share Link Silently Overwrites Saved Local Plan (`src/state/planStore.ts:148-205`) & Unchecked Length (`src/components/Header.tsx:36-44`):**
   - Opening a `#plan=` link loads the shared plan into `state.plan`, and `usePlanStore`'s `useEffect` immediately overwrites `localStorage['pranalika.plan.v1']`, destroying any existing local plan without confirmation.
   - `Header.tsx:37` (`copyLink`) calls `shareHash(current)` without validating whether the encoded hash exceeds `MAX_SHARE_CHARS` (`32_000` in `src/state/share.ts:6`); large plans with multiple detailed quotes can produce share URLs that fail to load with `"That share link is too large to open."`.
5. **[Medium] Desktop Floating Progress Button Overlaps Sidebar Footer Controls (`src/components/ProgressPanel.tsx:63`, `src/components/Header.tsx:49, 148-179`):**
   - On `md+` screens, `Header` is a sticky full-height left sidebar (`z-30`) whose bottom holds `Share link`, `Print summary`, and `Reset`. `ProgressPanel`'s toggle pill uses `fixed bottom-5 left-5 z-40`, visually and interactively sitting directly over the bottom-left sidebar controls.
   - `ProgressPanel`'s `<aside id="progress-panel">` also lacks `role="dialog"` / `aria-modal` / backdrop dismissal / focus trapping.
6. **[Medium] `Tab` Interception & Label Mismatches (`src/components/DescribeEvent.tsx:20-24`, `src/components/TaskRow.tsx:153-161`):**
   - `DescribeEvent.tsx` intercepts `Tab` (`event.preventDefault()`) when `#describe` is empty to insert `EXAMPLE_EVENT`, disrupting standard single-press keyboard navigation out of the textarea.
   - `TaskRow.tsx` wraps `<input aria-label="Delayed by (days)" />` inside `<Field label="Delay this task by how many days?">`, causing the visible label and accessible name to diverge (WCAG 2.5.3).
7. **[Medium] "New conversation" Mid-Flight Race (`src/components/AskPlanner.tsx:55-58`):**
   - Clicking `New conversation` while `busy === true` clears `turns` without calling `ai.reset()` to abort the in-flight request; when the request resolves, an assistant reply is appended without its preceding user turn.
8. **[Low] Verified Under-Budget Quote Savings Stay Locked (`src/engine/budget.ts:138-183`, `src/engine/tradeoffs.ts:47-62`):**
   - `budgetStatus` computes `overBy` by summing positive per-category shortfalls without subtracting unused surplus from categories whose verified quote came in under allocation, and `trimOption` ignores verified categories (`!n.verified`). Users must manually unlock/drag down the under-budget category slider to free those funds.
9. **[Low] Other Minor Bugs & Edge Cases:**
   - `api/parse-intake.ts:11` passes UTC `today` (`new Date().toISOString().slice(0, 10)`) to Gemini while `today` is not part of the cache key (`api/_lib/http.ts:225`) and lags IST (`UTC+5:30`) between 00:00 and 05:30 IST.
   - `BudgetTab.tsx:156-160` dispatches `setGuests` on every keystroke (`onChange`) rather than on blur/Enter like total budget and per-plate inputs; `PlanSetup.tsx:58-61` flashes an error message mid-typing (e.g., `"8."` before `"8.5 lakh"`).
   - `scripts/dev-api.ts:24, 102` truncates request bodies at `64 KB` (causing `400 INVALID_INPUT` rather than `413 PAYLOAD_TOO_LARGE` if `Content-Length` is omitted) and only loads `GEMINI_API_KEY` / `GEMINI_MODEL` from `.env` (ignoring `KV_REST_API_*`).
   - `src/engine/calendar.ts:16-20` folds lines every 74 UTF-16 characters rather than 75 UTF-8 octets (RFC 5545), which can exceed 75 bytes for Devanagari/emoji text.

### Unused Code, Dead Fields, and Documentation Drift

- `public/vite.svg` is an unused duplicate of `public/favicon.svg`.
- `src/engine/quotes.ts:158`: `unacceptCategory` is exported and unit-tested, but never wired into `src/state/planStore.ts` or `src/components/QuoteComparison.tsx` (users cannot unaccept a quote without removing it).
- `src/engine/money.ts:70`: `largestRemainderRound` is unused outside `tests/engine/money.test.ts`.
- `src/schemas/ai.ts:45` & `api/_lib/prompts.ts:16`: `parse-intake` extracts `city`, but `src/components/PlanSetup.tsx:63-90` (`applyParsed`) ignores `result.city` completely.
- `src/components/QuoteComparison.tsx:22`: `CategoryTable` computes `flags: compareQuote(s.quote, plan)` and never uses `c.flags`.
- `src/lib/branding.ts`: `BRAND.company`, `tagline`, `subtitle`, `shortName`, `primaryColor`, `supportEmail`, and `version` (`'2.0.0'` vs `package.json` `'1.0.0'`) are unused outside `branding.ts`.
- **Documentation drift:** `README.md:11, 219` cites `405 unit + 14 e2e` tests while `docs/TESTING.md:23` cites `380` unit/integration tests (there are 30 unit test files in `tests/` and 2 spec files in `e2e/`); `docs/ARCHITECTURE.md:3` mentions "five thin serverless functions" whereas `api/` has 6 endpoints.

### Security Issues & Considerations

The codebase applies strong defense-in-depth (`GEMINI_API_KEY` server-only, strict CSP without `unsafe-inline` in `vercel.json`, Zod validation on both sides, React text-only rendering, 8 KB body cap, prompt-injection wrapping, SHA-256 hashed Redis keys). Remaining gaps and inherent risks:

1. **Header-Trust Limits (`api/_lib/http.ts:56-63, 128-137`):** `sameOrigin` compares `Origin` against `x-forwarded-host` / `host` (which non-browser scripts can forge, as documented in `SECURITY.md`, and non-Vercel proxies that do not overwrite `x-forwarded-host` would trust client-supplied host headers). `clientIp` falls back to `x-forwarded-for` or `'unknown'` outside Vercel/proxies, enabling rate-limit evasion via `X-Forwarded-For` spoofing or collapsing clients into a single `'unknown'` bucket.
2. **In-Memory Fallback & Fail-Open Rate Limiting (`api/_lib/http.ts:89-96`, `api/_lib/store.ts:53-66`):** Without `KV_REST_API_URL`/`TOKEN` (or when Redis times out after 1.5 s), rate limiting resets across serverless cold starts and instances, allowing >20 requests per 5 minutes per IP across distributed instances.
3. **Unencrypted Share Links (`src/state/share.ts`):** `#plan=...` embeds full budget numbers, task assignees, and vendor quotations in plaintext base64url in URLs; anyone holding the URL (including browser history or link logs) can read the entire plan.
4. **Model Chain Maintenance Risk (`api/_lib/model.ts:11-19`):** `DEFAULT_CHAIN` lists `gemini-4-argon`, `gemini-3.6-flash`, `gemini-3.5-flash`, `gemini-3-flash-preview`, `gemini-2.5-flash`, `gemini-3.1-flash-lite`, `gemini-2.5-flash-lite`. Any model ID not active on the configured API key triggers a `404` on first cold invocation before being cooled down for 1 hour (`COOLDOWN_MS.retired`), adding latency; also `thinkingFor` sends `thinkingLevel` to any non-`gemini-2.5*` custom `GEMINI_MODEL`, which would fail on older Gemini families.

### Performance, Accessibility, and SEO Gaps

- **Performance:** Very well optimized overall; minor gaps include un-memoized `planReadiness`/`vendorChecklist` calls inside `Header.tsx:33` and `ProgressPanel.tsx:34-36` (which sorts `plan.tasks` even when `open === false`).
- **Accessibility:** Aside from the high-severity dark-mode `bg-warn text-white` contrast defect (`BudgetTab.tsx:103`), missing `<progress>` `aria-label` (`ProgressPanel.tsx:101`), `Tab` hijack (`DescribeEvent.tsx:20`), label mismatch (`TaskRow.tsx:153-161`), and missing dialog semantics on `ProgressPanel`, `QuoteComparison` (`min-w-[28rem]`) relies on horizontal card scroll on narrow phones (`< 448 px`).
- **SEO:** Client-only SPA shell (`index.html`) lacks Open Graph (`og:*`), Twitter card tags, `canonical` URL, `robots.txt`, and `sitemap.xml`, limiting rich link previews when sharing links on WhatsApp/social apps.

### Dependencies & Audit Status

- **Environment Check Observed:** `node_modules/` is not currently installed in `cleb-planner/`, so running `npm run check`, `npm run format:check`, and `npm run build` exited with code `1` (`'tsc' is not recognized` / `'prettier' is not recognized`). `npm audit --json` could not complete within the offline/sandboxed environment (hung waiting on registry access and was cancelled).
- **Deprecated Packages Flagged in `package-lock.json`:**
  - `eslint@9.39.5` (devDependency): marked deprecated (`"This version is no longer supported"`).
  - `node-domexception@1.0.0` (transitive under `@google/genai` -> `node-fetch`/`fetch-blob`): marked deprecated (`"Use your platform's native DOMException instead"`).
- **Older Major Versions:** `react` / `react-dom` are on `18.3.1` (while React 19 is available), `tailwindcss` is on `3.4.19` (v4 is available), and `vitest-axe` is pre-1.0 (`0.1.0`). Meanwhile, `@types/node` (`26.6.5`) targets Node 26 types while `engines.node` specifies `>=20` and CI uses Node `22`.

---

## 6. How to Run It

All commands execute inside the project root (`cleb-planner/`):

### 1. Prerequisites & Install

- **Node.js:** `>= 20` (observed locally: Node `v24.21.0`, npm `11.19.0`; CI uses Node `22`).
- Install exact locked dependencies:
  ```bash
  cd cleb-planner
  npm ci
  ```
  _(Use `npm install` if modifying dependencies.)_

### 2. Configure Environment Variables

Create `.env` from `.env.example`:

```powershell
Copy-Item .env.example .env
```

Set `GEMINI_API_KEY` (required for AI endpoints; without it, deterministic planning works and Ask Planner falls back to `localAnswer`). Optionally set `GEMINI_MODEL`, `KV_REST_API_URL`, and `KV_REST_API_TOKEN`.

### 3. Run Locally

```bash
npm run dev
```

Starts Vite with `scripts/dev-api.ts` serving both the React frontend and all six `/api/*` handlers at the same local origin.

### 4. Verify Quality, Tests, and Coverage

```bash
npm run format:check   # Prettier formatting check
npm run check          # tsc --noEmit && eslint . && vitest run
npm run coverage       # Vitest + V8 coverage (thresholds: 100% lines/stmts/funcs, 99% branches)
npx playwright install chromium   # Once, for real-browser tests
npm run e2e            # Builds app, serves under vercel.json CSP via vite preview, runs Playwright + axe
```

### 5. Production Build & Preview

```bash
npm run build          # Runs tsc --noEmit && vite build -> dist/
npm run preview        # Serves dist/ locally with vercel.json security headers
```

### 6. Deploy (Vercel)

1. Import the repository into Vercel with Root Directory set to `cleb-planner` (if deploying from the wrapper repo) and Framework Preset **Vite** (build: `npm run build`, output: `dist`).
2. Add server-side env vars `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`).
3. Optionally attach **Vercel Storage -> Upstash for Redis** to automatically inject `KV_REST_API_URL` and `KV_REST_API_TOKEN` for shared cross-instance caching and rate limiting.

---

## 7. Improvement Suggestions

### High Priority

1. **Fix Dark-Mode Button Contrast (`src/components/BudgetTab.tsx:103`):**
   - Replace `text-white` with `text-on-accent` (matching line 96) or a dark-mode high-contrast warning foreground token so the `Options` button meets WCAG AA (`>= 4.5:1`) in dark mode, and add an E2E dark-mode axe check specifically for the over-budget state (`e2e/app.spec.ts`) plus a `theme.test.tsx` assertion.
2. **Add Missing Accessible Label on Drawer Progress Bar (`src/components/ProgressPanel.tsx:101-105`):**
   - Add `aria-label="Plan readiness percent"` to `<progress>` and include an open-drawer axe check in `tests/ui/a11y.test.tsx` / `e2e/app.spec.ts`.
3. **Prevent Streaming Watchdog From Exceeding `MODEL_TIMEOUT_MS` (`api/_lib/model.ts:97-150`):**
   - Pass the absolute `attemptDeadline = Math.min(Date.now() + MODEL_TIMEOUT_MS, deadline)` into `attempt()` and compute `Math.min(ms, Math.max(0, attemptDeadline - Date.now()))` inside `arm()` so trickling chunks cannot stretch an attempt past the 30 s budget.
4. **Protect Local Plans When Opening Share Links (`src/state/planStore.ts:148-205` & `src/components/Header.tsx:36-44`):**
   - When opening `#plan=...` while an existing `STORAGE_KEY` plan exists, avoid silently overwriting `localStorage` until the user confirms saving/replacing their local plan (or show a prompt/read-only preview option).
   - Check `encodePlan(current).length <= MAX_SHARE_CHARS` in `Header.tsx` (`copyLink`) and warn the user if the plan exceeds the 32,000-char limit.

### Medium Priority

5. **Fix Desktop Floating Progress Button Overlap & Drawer Semantics (`src/components/ProgressPanel.tsx:63, 73-80`):**
   - Dock the Progress trigger inside the desktop sidebar (`Header.tsx`) or position the floating pill on the bottom-right (`bottom-5 right-5`) so it does not cover `Share link` / `Print summary` / `Reset` on desktop viewports. Add `role="dialog"`, `aria-modal="true"`, and a backdrop overlay when open.
6. **Fix Keyboard & Label Accessibility Friction (`src/components/DescribeEvent.tsx:20-24`, `src/components/TaskRow.tsx:153-161`):**
   - Replace `Tab`-key hijacking in `DescribeEvent.tsx` with an explicit `"Use example"` button so `Tab` always moves focus predictably for keyboard/screen-reader users.
   - Align the visible label and `aria-label` in `TaskRow.tsx` (remove the overriding `aria-label` or match the visible text) to satisfy WCAG 2.5.3 Label in Name.
7. **Cancel In-Flight AI Requests on "New conversation" (`src/components/AskPlanner.tsx:55-58`):**
   - Call `ai.reset()` alongside `setTurns([])` in the `New conversation` click handler (or disable the button while `busy`).
8. **Persist or Remove `city` from Intake (`src/schemas/ai.ts:45`, `src/components/PlanSetup.tsx:63-90`):**
   - Either store `city` on `Plan` and pass it into `suggest-ideas` / `ask-planner` / `PrintSummary` (highly relevant for Indian weddings/catering), or remove `city` from `IntakeParseSchema` and `INTAKE_PROMPT`.
9. **Support Unaccepting a Quote & Reclaiming Under-Budget Verified Surplus (`src/engine/quotes.ts:158`, `src/engine/budget.ts`, `src/components/QuoteComparison.tsx`):**
   - Wire `unacceptCategory` into `planStore.ts` and `QuoteComparison.tsx` so users can revert a category back to an estimate without deleting the quote, and consider exposing verified under-budget savings in `budgetStatus` / `tradeoffs.ts`.

### Low Priority

10. **Clean Up Unused Code & Files:**
    - Remove unused `public/vite.svg`, unused `c.flags` calculation in `QuoteComparison.tsx:22`, unused `largestRemainderRound` (or mark test-only), and align `BRAND.version` (`2.0.0` in `src/lib/branding.ts`) with `package.json` (`1.0.0`) while removing unused `BRAND` properties.
11. **Align Dev & Timezone Edge Cases (`scripts/dev-api.ts`, `api/parse-intake.ts`, `src/engine/calendar.ts`):**
    - Forward `KV_REST_API_*` / `UPSTASH_REDIS_REST_*` in `scripts/dev-api.ts` and reject >8 KB bodies cleanly instead of truncating at 64 KB.
    - Pass client local `today` (or IST `Asia/Kolkata` fallback) to `parse-intake` and include it in the cache key.
    - Fold `.ics` lines by UTF-8 byte length (`<= 75` octets) in `src/engine/calendar.ts`.
12. **Upgrade Deprecated ESLint & Improve SEO/Social Metadata (`package.json`, `index.html`):**
    - Plan upgrade from deprecated `eslint@9.39.5` to supported ESLint v10 (once plugin ecosystem compatibility is verified) and add Open Graph / Twitter meta tags in `index.html` for rich WhatsApp/social link previews.
    - Reconcile test/endpoint counts across `README.md`, `docs/TESTING.md`, and `docs/ARCHITECTURE.md`.
