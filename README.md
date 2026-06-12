# Spotter (Next.js full stack)

Single Next.js app: React frontend + API routes (geocoding, routing, FMCSA HOS engine).

No Django required.

## Setup

```bash
cd next
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## API routes

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health/` | Health check |
| GET | `/api/places/search/?q=` | Place autocomplete |
| POST | `/api/trip/plan/` | Plan trip + daily logs |

## Deploy (Vercel)

1. **Project Settings → General**
   - **Framework Preset:** Next.js
   - **Root Directory:** `.` (repo root)
   - **Output Directory:** leave **empty** (do not use `dist` — that was for Vite)
   - **Build Command:** `npm run build` (default)

2. Push and redeploy. `vercel.json` in this repo sets `"framework": "nextjs"`.

No environment variables required.

**Note:** Trip planning can take 10–60s. The `/api/trip/plan` route sets `maxDuration = 120` (Vercel Pro may be required for >10s serverless timeout).

## Legacy Django backend

The original Django API lives in `../react+django/backend` and is no longer required for local dev or deploy.
