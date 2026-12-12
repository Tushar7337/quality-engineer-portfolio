import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import { taskStore, type TaskFilter } from "./tasks.js";

const app = express();
function isTaskFilter(value: unknown): value is TaskFilter {
  return value === "all" || value === "active" || value === "completed";
}

const allowedOrigins = (process.env.CORS_ORIGINS
  ?? "http://localhost:5173,http://127.0.0.1:5173,https://tushar7337.github.io")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: "10kb" }));

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.get("/api/tasks", (request, response) => {
  const requestedFilter: unknown = request.query.filter ?? "all";
  if (!isTaskFilter(requestedFilter)) {
    response.status(400).json({ error: "Filter must be all, active, or completed." });
    return;
  }

  response.json({ tasks: taskStore.list(requestedFilter) });
});

app.post("/api/tasks", (request, response) => {
  const title = request.body?.title;
  if (typeof title !== "string" || title.trim().length === 0) {
    response.status(400).json({ error: "Task title is required." });
    return;
  }
  if (title.trim().length > 100) {
    response.status(400).json({ error: "Task title must be 100 characters or fewer." });
    return;
  }

  response.status(201).json({ task: taskStore.create(title.trim()) });
});

app.patch("/api/tasks/:id", (request, response) => {
  const completed = request.body?.completed;
  if (typeof completed !== "boolean") {
    response.status(400).json({ error: "Completed must be a boolean." });
    return;
  }

  const task = taskStore.setCompleted(request.params.id, completed);
  if (!task) {
    response.status(404).json({ error: "Task not found." });
    return;
  }

  response.json({ task });
});

app.delete("/api/tasks", (request, response) => {
  if (request.query.completed !== "true") {
    response.status(400).json({ error: "Use completed=true to clear completed tasks." });
    return;
  }

  response.json({ deleted: taskStore.clearCompleted() });
});

app.delete("/api/tasks/:id", (request, response) => {
  if (!taskStore.delete(request.params.id)) {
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

app.use(handleError);

export default app;
