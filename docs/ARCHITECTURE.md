# Architecture

Event Manager AI is a single-page React + TypeScript application paired with a pure deterministic engine and server-side multi-agent orchestration backed by Gemini (`@google/genai`). One rule governs both layers: **Mastermind, Workhorse, and Devil’s Advocate handle strategic planning, execution, and adversarial review, while pure TypeScript enforces every INR arithmetic invariant, date rule, dependency order, and schedule interval.**

```mermaid
flowchart LR
  U([Organizer]) --> UI[React UI]
  UI -->|Setup request| ORCH["/api/orchestrate-plan (NDJSON)"]
  ORCH --> MM[Agent 1: Mastermind]
  MM -->|Plan Blueprint| WH[Agent 2: Workhorse]
  WH -->|Schedule, Budget, Checklist| DA[Agent 3: Devil's Advocate]
  DA -->|Targeted revision instruction| WH
  DA -->|Validated deliverables| UI
  UI -->|dispatch| R[Reducer: Plan store]
  R --> E[Deterministic Engine]
  E -->|audit, options, insights| UI
  R -->|autosave| LS[(localStorage)]
  R -->|base64url <= 32KB| SL[Share link]
  ORCH -.optional.-> KV[(Vercel KV / Upstash)]
```

## Multi-agent pipeline

| Agent                                              | Role                         | Input                                                                 | Output                                                                                                        |
| -------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Mastermind (`api/_agents/mastermind.ts`)           | Chief Planning Strategist    | Event type, date, total INR budget, guests, optional notes            | Planning strategy, task decomposition, dependencies, constraints, validation criteria                         |
| Workhorse (`api/_agents/workhorse.ts`)             | Execution Specialist         | Mastermind blueprint (+ targeted correction feedback on retry)        | Non-overlapping `schedule`, adapted `allocations`, 6-stage `tasks` checklist                                  |
| Devil’s Advocate (`api/_agents/devilsAdvocate.ts`) | Independent Quality Reviewer | Mastermind criteria + deterministic findings + Workhorse deliverables | Verdict (`approved`, `changes_requested`, `approved_with_warnings`), severity findings, affected deliverables |

When Devil’s Advocate finds critical errors (`changes_requested`), `api/_agents/orchestrator.ts` sends only the flagged deliverables back to Workhorse (bounded to `MAX_REVISIONS = 2`). Small rounding mismatches (`<= max(100, 2% of totalBudget)`) are reconciled deterministically with `reconcileBudgetAllocations`.

## Layers

| Layer           | Folder           | Responsibility                                                                                                                                                                                                                                                                                        | Depends on                         |
| --------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Schemas         | `src/schemas`    | Shared Zod schemas (`base.ts`, `agents.ts`, `ai.ts`) for plans, quotes, agents, requests, and NDJSON events                                                                                                                                                                                           | zod                                |
| Engine          | `src/engine`     | Pure business logic: budget allocation/redistribution (`10` categories adapted per `8` event types), deterministic schedule & checklist audits (`auditSchedule.ts`, `auditBudgetChecklist.ts`, `validator.ts`), compression, trade-offs, quotes, insights, advisor, UTF-8 `.ics`/`.csv`/`.md` exports | schemas                            |
| Agents (client) | `src/agents`     | Real-time NDJSON orchestration hook (`useOrchestration.ts`) and section regeneration helper (`regenerate.ts`)                                                                                                                                                                                         | lib, engine, schemas               |
| State           | `src/state`      | `useReducer` store, shared-link non-overwrite preview (`sharedPreview` / `commitShared`), size-guarded share URLs                                                                                                                                                                                     | engine, schemas                    |
| UI              | `src/components` | Landing view, 4-field setup, live 3-agent collaboration monitor, 7-tab dashboard, print view, progress dialog                                                                                                                                                                                         | agents, engine, state, lib         |
| Server agents   | `api/_agents`    | System prompts, Mastermind, Workhorse, Devil’s Advocate, bounded orchestrator loop                                                                                                                                                                                                                    | `api/_lib`, engine, schemas        |
| API endpoints   | `api/`           | 8 Vercel serverless endpoints wrapped with `createHandler`                                                                                                                                                                                                                                            | `api/_lib`, `api/_agents`, schemas |
| API lib         | `api/_lib`       | Method/origin/content-type/body-limit/rate-limit guards, cache, optional KV store, Gemini streaming & failover with bounded attempt deadlines                                                                                                                                                         | @google/genai, zod                 |

## Deterministic invariants

| Problem                    | Approach                                                                                                                                         | Where                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| Split a budget in INR      | Adapted active categories per event type, priority weighting, contingency preservation, `largestRemainderRound` to sum strictly to `totalBudget` | `budget.ts`, `validator.ts`, `money.ts`     |
| Schedule verification      | Valid `HH:MM` format, `start < end`, strict overlap detection, topological dependency sort                                                       | `auditSchedule.ts`, `timeline.ts`           |
| Checklist & deadline audit | Stage coverage, dependency cycle check, deadlines `<= eventDate`, late-runway proportional compression                                           | `auditBudgetChecklist.ts`, `compression.ts` |
| Close an overspend         | Up to three actionable options including under-budget verified quotation surplus recovery                                                        | `tradeoffs.ts`                              |
| Bilingual copilot fallback | Local answers grounded in live `planFacts` when Gemini is unreachable                                                                            | `advisor.ts`, `insights.ts`                 |
