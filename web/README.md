# KSC Demo — Đề 05 Broker Social Monitoring

Next.js web MVP for Kansas Capital / AVI Realty topic 05.

## Stack

- Next.js (App Router) + TypeScript + Tailwind
- Supabase Postgres (`KSC_Demo` project)
- Deploy target: Vercel

## Setup

1. Copy `.env.example` → `.env.local` (point at `KSC_Demo` Supabase).
2. Set `SUPABASE_SERVICE_ROLE_KEY` from Supabase → Settings → API.
3. Set `ANTHROPIC_API_KEY` so the floating AI Agent (`/api/agent`) works.
4. Install & run:

```bash
cd web
npm install
npm run data:recompute
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Vercel

- Framework: Next.js — project **Root Directory** must be `web` (see `vercel.json`).
- Region: `sin1` (Singapore).
- Env vars: same as `.env.example`. `ANTHROPIC_API_KEY` is required for the AI Agent in production.

## Main routes

| Route | Purpose |
|---|---|
| `/monitor` | Unified KPI monitor (company ↔ dept ↔ employee by filters) |
| `/company` `/department` `/employee` | Redirect → `/monitor` |
| `/catalog` | Brokers / accounts / company posts / rules |
| `/rules` | Edit KPI rules → recompute |
| `/queue` | Evidence review queue |
| `/api/export` | CSV export (`level=company\|department\|employee`) |

## Demo tips

- Toggle **Pilot 20 / Full 200** in the filter bar.
- Change LIKE min or POST window on `/rules`, then save.
- Click **Tính lại KPI** after data/rule changes.
- On `/monitor`, filter Phòng / Nhân viên (or click table rows) to drill company → dept → employee → `/records`.
