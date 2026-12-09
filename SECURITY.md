# Security

## Reporting a problem

Please open a private security advisory on this repository (Security → Advisories → Report a vulnerability) instead of a public issue. Include the steps to reproduce and the impact you expect.

## How the app protects users and the AI budget

| Layer            | Measure                                                                                                                                                                                                                                                         |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Secrets          | `GEMINI_API_KEY` exists only in the server environment. It is never sent to the browser, logged, or committed (`.env` is gitignored).                                                                                                                           |
| API access       | POST only, `application/json` only (case-insensitive header check), same-origin only (`403 FORBIDDEN_ORIGIN`), per-IP rate limit, 8 KB standard cap and 24 KB orchestration/section-regeneration cap.                                                           |
| AI output        | Gemini runs in JSON mode with strict schemas (`src/schemas/agents.ts` & `ai.ts`). Results are validated server-side (`502 AI_RESPONSE_INVALID`) and again on the client; deterministic checks override unsafe agent approvals.                                  |
| Bounded retries  | Multi-agent revision passes are strictly bounded (`MAX_REVISIONS = 2`), with absolute per-attempt model deadlines (`attemptDeadline`) and client disconnect cancellation.                                                                                       |
| Prompt injection | Untrusted text is delimited inside `<user_text>` with embedded closing tags stripped and explicit instructions never to fabricate quotes or bypass rules.                                                                                                       |
| Errors           | Short structured error codes only (`INTERNAL`, `AI_UNAVAILABLE`, `AI_TIMEOUT`, etc.); zero stack traces, prompts, or user inputs logged.                                                                                                                        |
| Browser          | Strict CSP (`default-src 'self'`, `style-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`), HSTS, `X-Frame-Options: DENY`, COOP, `nosniff`, referrer & permissions policies. Verified under `vite preview` in Playwright.                             |
| Shared links     | Checked against `MAX_SHARE_CHARS` before link generation (`tryShareHash`) and before decoding (`decodePlan`), verified against Zod + mathematical & DAG invariants, and loaded in non-overwriting `sharedPreview` mode when local storage already holds a plan. |
| Dependencies     | Lockfile committed, `npm ci` in CI, `npm audit --audit-level=high` enforced in CI.                                                                                                                                                                              |

## Known limits

With `KV_REST_API_URL` and `KV_REST_API_TOKEN` set (Vercel's Upstash Redis integration), the rate limit and response cache are shared by every serverless instance; store keys are SHA-256 hashes, so no user text is stored as a key. Without them, both fall back to per-instance memory, and an unreachable store fails open to memory after 1.5 s rather than breaking the app. A determined server-side caller can forge an `Origin` header; the rate limit and validation still apply to them.
