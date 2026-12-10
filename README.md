# KSC_Demo

Kansas Capital CNTT & AI practical exam workspace — Đề 05 Broker Social Monitoring.

## App

- `web/` — Next.js + Supabase monitoring MVP (AI Agent chat included)
- Deploy target: **Vercel** (Root Directory = `web`)

Exam briefs / UI mocks live locally in `SRS/` and `UI_Guide/` and are gitignored.

## Local setup

```bash
cd web
cp .env.example .env.local
# fill Supabase + ANTHROPIC_API_KEY
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). See `web/README.md` for routes and demo tips.

## Vercel deploy

1. Import this GitHub repo in [Vercel](https://vercel.com/new).
2. Set **Root Directory** to `web`.
3. Add environment variables (Production + Preview):

| Variable | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | anon / public key |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | server-only; KPI recompute / admin |
| `ANTHROPIC_API_KEY` | yes for AI Agent | without it `/api/agent` returns 503 |
| `DEMO_SESSION_SECRET` | recommended | HMAC for demo role cookie |
| `RESET_DATA_PASSWORD` | optional | gate for hard reset API |

4. Deploy. Agent route allows up to **180s** (`maxDuration`) for tool rounds.

Or from CLI (after `vercel login`):

```bash
cd web
vercel link
vercel env pull .env.local
vercel --prod
```
