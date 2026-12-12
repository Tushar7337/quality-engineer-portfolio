# Quality Lab

A full-stack portfolio project and automation testing sample. The task board uses a TypeScript REST API with SQLite persistence; Playwright covers both API behavior and browser journeys.

The root `index.html`, `styles.css`, and `script.js` are retained for the current GitHub Pages site. The full-stack frontend source is in `frontend/`; GitHub Pages cannot run the backend API, so the existing live page remains unchanged until the backend is deployed separately.

## Project layout

```text
frontend/       Vite app, HTML, CSS, and TypeScript client
backend/        Express REST API and SQLite task store
qa/
  API/          Playwright API tests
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

Open `http://127.0.0.1:5173`. The frontend proxies `/api` requests to the API at `http://127.0.0.1:4000`. Tasks are stored in `backend/data/quality-lab.sqlite`.

This is a public demo with no user accounts, so tasks are shared by visitors on the same API. Do not enter private information. GitHub Pages can serve the frontend but cannot run the API; deploy the backend separately and configure `VITE_API_BASE_URL` and `CORS_ORIGINS` before switching the public frontend to the API-backed version.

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
| `GET` | `/api/tasks?filter=all\|active\|completed` | List tasks |
| `POST` | `/api/tasks` | Create a task (`{"title":"..."}`) |
| `PATCH` | `/api/tasks/:id` | Set completion (`{"completed":true}`) |
| `DELETE` | `/api/tasks/:id` | Delete one task |
| `DELETE` | `/api/tasks?completed=true` | Clear completed tasks |

Set `DATABASE_PATH` to choose a different SQLite file. Set `CORS_ORIGINS` to a comma-separated allowlist when the frontend and API are deployed on different origins. For a separately hosted frontend, set `VITE_API_BASE_URL` to the API's `/api` URL at build time.
