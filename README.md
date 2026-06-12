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

- Root directory: `next`
- Build: `npm run build`
- Trip planning can take 10–60s on cold requests; `maxDuration` is set to 120s on the plan route (requires Vercel Pro for >10s on serverless, or use a long-running Node host)

## Legacy Django backend

The original Django API lives in `../react+django/backend` and is no longer required for local dev or deploy.
