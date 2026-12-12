import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express, {
  type ErrorRequestHandler,
  type Request,
  type RequestHandler,
  type Response
} from "express";
import { authStore, type AuthUser } from "./auth.js";
import {
  taskStore,
  type PriorityFilter,
  type TaskFilter
} from "./tasks.js";

const app = express();
const allowedOrigins = (process.env.CORS_ORIGINS
  ?? "http://localhost:5173,http://127.0.0.1:5173,https://tushar7337.github.io")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

function isEmail(value: unknown): value is string {
  return typeof value === "string" &&
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isTaskFilter(value: unknown): value is TaskFilter {
  return value === "all" || value === "active" || value === "completed";
}

function isPriorityFilter(value: unknown): value is PriorityFilter {
  return value === "all" || value === "low" || value === "normal" || value === "high";
}

function bearerToken(request: Request): string | undefined {
  const authorization = request.headers.authorization;
  if (typeof authorization !== "string") return undefined;
  return /^Bearer ([A-Za-z0-9_-]+)$/.exec(authorization)?.[1];
}

const requireAuth: RequestHandler = async (request, response, next) => {
  try {
    const token = bearerToken(request);
    const user = token ? await authStore.userForToken(token) : undefined;
    if (!user) {
      response.status(401).json({ error: "Sign in is required." });
      return;
    }

    response.locals.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

function authenticatedUser(response: Response): AuthUser | undefined {
  return response.locals.user;
}

app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: "10kb" }));

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.post("/api/auth/signup", async (request, response) => {
  const displayName = typeof request.body?.displayName === "string"
    ? request.body.displayName.trim()
    : "";
  const email = request.body?.email;
  const password = request.body?.password;

  if (displayName.length < 1 || displayName.length > 80) {
    response.status(400).json({ error: "Name must be between 1 and 80 characters." });
    return;
  }
  if (!isEmail(email)) {
    response.status(400).json({ error: "Enter a valid email address." });
    return;
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    response.status(400).json({ error: "Password must be between 8 and 128 characters." });
    return;
  }

  const normalizedEmail = email.toLowerCase();
  const user = await authStore.register(displayName, normalizedEmail, password);
  if (!user) {
    response.status(409).json({ error: "An account with this email already exists." });
    return;
  }

  response.status(201).json({
    user,
    token: await authStore.createSession(user.id)
  });
});

app.post("/api/auth/signin", async (request, response) => {
  const email = request.body?.email;
  const password = request.body?.password;
  if (!isEmail(email) || typeof password !== "string" || password.length < 1 || password.length > 128) {
    response.status(400).json({ error: "Enter a valid email and password." });
    return;
  }

  const user = await authStore.authenticate(email.toLowerCase(), password);
  if (!user) {
    response.status(401).json({ error: "Email or password is incorrect." });
    return;
  }

  response.json({
    user,
    token: await authStore.createSession(user.id)
  });
});

app.get("/api/auth/me", requireAuth, (_request, response) => {
  const user = authenticatedUser(response);
  if (!user) {
    response.status(401).json({ error: "Sign in is required." });
    return;
  }
  response.json({ user });
});

app.post("/api/auth/signout", async (request, response) => {
  const token = bearerToken(request);
  if (!token) {
    response.status(401).json({ error: "Sign in is required." });
    return;
  }
  await authStore.revokeSession(token);
  response.json({ signedOut: true });
});

app.get("/api/tasks", requireAuth, async (request, response) => {
  const user = authenticatedUser(response);
  if (!user) {
    response.status(401).json({ error: "Sign in is required." });
    return;
  }

  const filter: unknown = request.query.filter ?? "all";
  const priority: unknown = request.query.priority ?? "all";
  const query: unknown = request.query.q ?? "";
  if (!isTaskFilter(filter)) {
    response.status(400).json({ error: "Filter must be all, active, or completed." });
    return;
  }
  if (!isPriorityFilter(priority)) {
    response.status(400).json({ error: "Priority must be all, low, normal, or high." });
    return;
  }
  if (typeof query !== "string" || query.length > 100) {
    response.status(400).json({ error: "Search text must be 100 characters or fewer." });
    return;
  }

  response.json({ tasks: await taskStore.list(user.id, filter, query.trim(), priority) });
});

app.post("/api/tasks", requireAuth, async (request, response) => {
  const user = authenticatedUser(response);
  if (!user) {
    response.status(401).json({ error: "Sign in is required." });
    return;
  }

  const title = request.body?.title;
  const priority: unknown = request.body?.priority ?? "normal";
  if (typeof title !== "string" || title.trim().length === 0) {
    response.status(400).json({ error: "Task title is required." });
    return;
  }
  if (title.trim().length > 100) {
    response.status(400).json({ error: "Task title must be 100 characters or fewer." });
    return;
  }
  if (priority !== "low" && priority !== "normal" && priority !== "high") {
    response.status(400).json({ error: "Priority must be low, normal, or high." });
    return;
  }

  response.status(201).json({
    task: await taskStore.create(user.id, title.trim(), priority)
  });
});

app.patch("/api/tasks/:id", requireAuth, async (request, response) => {
  const user = authenticatedUser(response);
  if (!user) {
    response.status(401).json({ error: "Sign in is required." });
    return;
  }

  const completed = request.body?.completed;
  if (typeof completed !== "boolean") {
    response.status(400).json({ error: "Completed must be a boolean." });
    return;
  }

  const task = await taskStore.setCompleted(user.id, request.params.id, completed);
  if (!task) {
    response.status(404).json({ error: "Task not found." });
    return;
  }
  response.json({ task });
});

app.delete("/api/tasks", requireAuth, async (request, response) => {
  const user = authenticatedUser(response);
  if (!user) {
    response.status(401).json({ error: "Sign in is required." });
    return;
  }

  if (request.query.completed !== "true") {
    response.status(400).json({ error: "Use completed=true to clear completed tasks." });
    return;
  }
  response.json({ deleted: await taskStore.clearCompleted(user.id) });
});

app.delete("/api/tasks/:id", requireAuth, async (request, response) => {
  const user = authenticatedUser(response);
  if (!user) {
    response.status(401).json({ error: "Sign in is required." });
    return;
  }

  if (!await taskStore.delete(user.id, request.params.id)) {
    response.status(404).json({ error: "Task not found." });
    return;
  }
  response.json({ deleted: true });
});

const handleError: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  if (error instanceof SyntaxError && "body" in error) {
    response.status(400).json({ error: "Request body must contain valid JSON." });
    return;
  }

  console.error("API request failed.", error);
  response.status(500).json({ error: "Internal server error." });
};

if (process.env.NODE_ENV === "production") {
  const frontendDirectory = resolve(
    dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
    "frontend",
    "dist"
  );
  app.use(express.static(frontendDirectory, { index: false }));
  app.use((request, response, next) => {
    if (request.method !== "GET" || request.path.startsWith("/api/")) {
      next();
      return;
    }
    response.sendFile(resolve(frontendDirectory, "index.html"));
  });
}

app.use(handleError);

export default app;
