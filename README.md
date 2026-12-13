# Quality Lab

A full-stack portfolio project and automation testing sample. The React task board uses an authenticated TypeScript REST API with SQLite for local development and PostgreSQL for hosting; Playwright covers API behavior and end-to-end browser journeys.

The root `index.html`, `styles.css`, and `script.js` are retained for the current GitHub Pages site. The full-stack frontend source is in `frontend/`; GitHub Pages cannot run the backend API, so the existing live page remains unchanged until the backend is deployed separately.

## Project layout

```text
frontend/       React and Vite application
backend/        Express REST API, authentication, and SQLite/PostgreSQL data access
qa/
  fixtures/
    auth.fixture.ts    API-created user/token and pre-authenticated browser page fixtures
  API/
    signup.api.spec.ts  API registration validation and duplicate-account tests
    login.api.spec.ts   API sign-in, session, and sign-out tests
    tasks.api.spec.ts   Authenticated task API tests
  e2e/
    signup.e2e.spec.ts  Browser registration and session-persistence tests
    login.e2e.spec.ts   Browser sign-in tests
    task-board.spec.ts Task search, filters, and CRUD tests
.github/
  workflows/    CI checks
```

## Run locally

Requirements: Node.js 22.5 or later and npm.

```sh
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. The frontend proxies `/api` requests to the API at `http://127.0.0.1:4000`. By default, local development uses SQLite at `backend/data/quality-lab.sqlite`.

This is a portfolio demo: it does not send email verification or provide password recovery. Use a demo-only password and do not enter sensitive information. Passwords are hashed and tasks are scoped to the signed-in user. The existing GitHub Pages URL remains a static portfolio; the authenticated version is served by the Render deployment described below. GitHub Pages cannot run the API.

## Public deployment

The Render blueprint in `render.yaml` builds and serves the React frontend and API together. It expects a PostgreSQL connection string from a managed database provider such as Neon:

1. Create a PostgreSQL project and copy its connection string; keep it private.
2. Deploy this GitHub repository through Render using the [Render blueprint flow](https://render.com/deploy?repo=https://github.com/Tushar7337/quality-engineer-portfolio).
3. Set the `DATABASE_URL` environment variable to the PostgreSQL connection string when prompted.
4. Open the public `onrender.com` URL shown by Render; sign-up and the API are served from that same origin.

The blueprint targets Render's free web-service plan. Check current provider quotas and billing before creating hosted resources. Free web instances may sleep when idle. Do not commit the database URL or enter real passwords into this portfolio demo.

## Quality checks

```sh
npm run typecheck
npm run test:api
npm run test:e2e
npm test
npm run build
```

`npm test` starts an isolated API and frontend for the test run and uses `.playwright/tasks.sqlite`, keeping test data separate from the local demo database. The CI workflow runs type checks and both test projects on pushes and pull requests.

Authenticated API and browser tests use the shared Playwright fixture to create a fresh account and token for each test. Browser tests install that token into session storage, and fixture teardown revokes it. Task API specs create and delete their own task data.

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

All task endpoints require a bearer session token; task operations are restricted to their owner. Set `DATABASE_PATH` to choose a different local SQLite file. Set `DATABASE_URL` to use PostgreSQL instead. Set `CORS_ORIGINS` to a comma-separated allowlist when the frontend and API are deployed on different origins. For a separately hosted frontend, set `VITE_API_BASE_URL` to the API's `/api` URL at build time.
