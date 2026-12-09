# Deployment

The app is built for Vercel: the Vite static build serves `dist/`, and each non-underscore `.ts` file under `api/` deploys as a serverless function (8 total: `orchestrate-plan`, `regenerate-section`, `parse-intake`, `extract-quote`, `explain-tradeoffs`, `suggest-ideas`, `review-plan`, `ask-planner`). Internal helper modules live under `api/_lib/` and `api/_agents/`. `vercel.json` sets strict CSP/security headers and a 60 s function duration limit.

## Steps

1. Import the repository in Vercel. Framework preset: **Vite** (build `npm run build`, output `dist`, root directory `cleb-planner`).
2. Add environment variables for Production, Preview, and Development:

| Variable                               | Required             | Value                                                                                                                                                                                                                               |
| -------------------------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GEMINI_API_KEY`                       | Yes, for AI features | Your Google AI Studio key. Never prefix it with `VITE_`.                                                                                                                                                                            |
| `GEMINI_MODEL`                         | No                   | Preferred model, or a comma-separated list. Default chain (newest first): `gemini-4-argon`, `gemini-3.6-flash`, `gemini-3.5-flash`, `gemini-3-flash-preview`, `gemini-2.5-flash`, `gemini-3.1-flash-lite`, `gemini-2.5-flash-lite`. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | No                   | Set automatically by **Storage -> Upstash for Redis**. Shares rate limiting and AI caching across serverless instances.                                                                                                             |

3. Deploy (`vercel --prod` or push to `main`).

## Checking a deployment

```bash
# Security headers (expect CSP with style-src 'self', HSTS, X-Frame-Options DENY)
curl -sI https://<your-app>.vercel.app/

# Cross-site and origin-less calls are refused
curl -s -X POST https://<your-app>.vercel.app/api/orchestrate-plan -H "Content-Type: application/json" -d '{}'
# -> {"error":"FORBIDDEN_ORIGIN"}

# Same-origin multi-agent orchestration call
curl -s -X POST https://<your-app>.vercel.app/api/orchestrate-plan \
  -H "Content-Type: application/json" -H "Origin: https://<your-app>.vercel.app" \
  -d '{"eventType":"corporate","eventDate":"2026-09-15","totalBudget":500000,"guests":120}'
```

## Local development

```bash
npm install
cp .env.example .env   # add GEMINI_API_KEY (and optional KV vars)
npm run dev            # Vite serves the UI and scripts/dev-api.ts serves all /api handlers
```

`vite preview` (used by Playwright E2E) applies the exact headers from `vercel.json` so strict CSP and security headers are verified before deploy.
