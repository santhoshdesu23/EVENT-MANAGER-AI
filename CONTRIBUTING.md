# Contributing

Thanks for helping. A few rules keep the project easy to trust.

## Setup

```bash
npm install
cp .env.example .env      # GEMINI_API_KEY is optional; tests never call the real API
npm run dev
```

## Before you open a pull request

```bash
npm run check             # typecheck, strict lint, unit and integration tests
npm run coverage          # fails below 99% lines overall or 100% lines in the engine
npm run e2e               # Playwright + axe (run `npx playwright install chromium` once)
npm run format:check
```

## Where code goes

- **Deterministic rules & validation:** only in `src/engine` (`validator.ts`, `auditSchedule.ts`, `auditBudgetChecklist.ts`, `budget.ts`, `timeline.ts`) as pure functions taking `today` explicitly. Add unit tests for every edge case.
- **Components & agents:** UI components render and dispatch; real-time orchestration hooks/helpers live in `src/agents`.
- **Server agents & endpoints:** schemas in `src/schemas/agents.ts` / `ai.ts`, prompts in `api/_agents/prompts.ts` / `api/_lib/prompts.ts`, orchestration in `api/_agents/`, thin handlers wrapped in `createHandler`. Never trust unvalidated model JSON.
- **Docs:** update `README.md` and the relevant file in `docs/` when behaviour changes.

## Style

- TypeScript strict; no `any`, `@ts-ignore` or non-null assertions.
- Prettier formatting and typescript-eslint `strictTypeChecked` are enforced in CI.
- Keep files small and single-purpose (components under 250 lines).
- Commit messages follow `type(scope): summary`, for example `feat(timeline): compress close events`.

## Security

Never commit keys. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).
