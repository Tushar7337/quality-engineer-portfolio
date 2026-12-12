# Quality Lab

A full-stack portfolio project and automation testing sample. The React task board uses an authenticated TypeScript REST API with SQLite persistence; Playwright covers API behavior and end-to-end browser journeys.

The root `index.html`, `styles.css`, and `script.js` are retained for the current GitHub Pages site. The full-stack frontend source is in `frontend/`; GitHub Pages cannot run the backend API, so the existing live page remains unchanged until the backend is deployed separately.

## Project layout

```text
frontend/       React and Vite application
backend/        Express REST API, authentication, and SQLite data store
qa/
  API/          Playwright API and authentication tests
  e2e/          Playwright browser end-to-end tests
.github/
  workflows/    CI checks
```

## Run locally

Requirements: Node.js 22.5 or later and npm.

```sh
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. The frontend proxies `/api` requests to the API at `http://127.0.0.1:4000`. Accounts, sessions, and tasks are stored in `backend/data/quality-lab.sqlite`.

This is a portfolio demo: it does not send email verification or provide password recovery. Use a demo-only password and do not enter sensitive information. Passwords are hashed and tasks are scoped to the signed-in user. GitHub Pages can serve the static frontend but cannot run the API; deploy the backend separately and configure `VITE_API_BASE_URL` and `CORS_ORIGINS` before switching the public frontend to the API-backed version.

## Quality checks

```sh
npm run typecheck
npm run test:api
npm run test:e2e
npm test
npm run build
```

`npm test` starts an isolated API and frontend for the test run and uses `.playwright/tasks.sqlite`, keeping test data separate from the local demo database. The CI workflow runs type checks and both test projects on pushes and pull requests.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Readiness check |
| `POST` | `/api/auth/signup` | Create an account and session |
| `POST` | `/api/auth/signin` | Authenticate and create a session |
| `GET` | `/api/auth/me` | Return the authenticated user |
| `POST` | `/api/auth/signout` | Revoke the current session |
| `GET` | `/api/tasks?filter=all\|active\|completed&priority=all\|low\|normal\|high&q=...` | Search and filter the user's tasks |
| `POST` | `/api/tasks` | Create a task (`{"title":"...","priority":"normal"}`) |
| `PATCH` | `/api/tasks/:id` | Set completion (`{"completed":true}`) |
| `DELETE` | `/api/tasks/:id` | Delete one task |
| `DELETE` | `/api/tasks?completed=true` | Clear completed tasks |

All task endpoints require a bearer session token; task operations are restricted to their owner. Set `DATABASE_PATH` to choose a different SQLite file. Set `CORS_ORIGINS` to a comma-separated allowlist when the frontend and API are deployed on different origins. For a separately hosted frontend, set `VITE_API_BASE_URL` to the API's `/api` URL at build time.
