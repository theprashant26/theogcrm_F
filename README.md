# OG CRM web app

The browser app for OG CRM. React 19 + TypeScript + Vite, talking only to the OG CRM API (`theogcrm_B`).

## Run it locally

Start the backend first (see its README); it listens on http://127.0.0.1:8000.

```bash
npm install
npm run dev          # http://localhost:5173 (proxies /api to the backend)
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` | Type-check and build to `dist/` |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests |
| `npm run api:types` | Regenerate `src/api/schema.d.ts` from `../theogcrm_B/openapi/schema.yml` |

## How it is put together

```
src/
├─ api/            typed client generated from the OpenAPI contract, token refresh, errors
├─ app/            router, session (who is signed in, current workspace)
├─ design-system/  Button, Field, Panel, Avatar, Logo, ThemeSwitch …
├─ features/       auth, shell, home (My day), leads (with calls and visits), visits, projects,
│                  distribution (rules, claim queue, availability), settings
├─ lib/            can() permissions, theme, formatting, safe redirects
└─ styles/app.css  Aubergine colour tokens for light and dark, Tailwind CSS v4
```

- **API types** come from the backend's OpenAPI contract, so a changed endpoint shows up as a type error here.
- **Sign-in**: the access token lives only in memory; the refresh token is an httpOnly cookie. A 401 triggers one shared refresh, then the request is retried once.
- **Workspaces**: the chosen workspace is remembered and sent as `X-Workspace-Id`. Switching clears every cached answer.
- **Leads**: saved views (My open leads, Follow-ups due, Not worked yet, Unassigned, All open, Qualified by delay, Closed) and filters live in the URL, so a view can be bookmarked or shared. Edits send `If-Match` with the lead's version; a conflict reloads the lead instead of overwriting someone else's change.
- **Calls and visits**: the lead page logs a call in two clicks (outcome, save) and schedules visits; both suggest the next stage (only ever forward) without forcing it. The Visits page groups visits by day with confirm, done, no-show, reschedule and cancel.
- **Distribution**: Settings → Distribution lists the rules in the order they're checked, with each person's count today, an inline editor and a "today's split" preview. My availability sets away-until and working hours. Claim queues show on My day as "Up for grabs".
- **Permissions**: `can(me, module, action)` reads the capabilities from `/api/v1/me` to hide controls. The server checks every call regardless.
- **Theme**: Light by default, Dark or System on request. The choice is applied before first paint, so there is no flash.

## Configuration

Copy `.env.example` to `.env` only when the API is on another origin (staging, production): set `VITE_API_BASE_URL`. Never put secrets in `VITE_` variables; they are shipped to every browser.
