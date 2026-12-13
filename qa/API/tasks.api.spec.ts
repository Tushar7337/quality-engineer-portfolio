import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { authHeaders, signUp } from "./auth.helper.js";

interface Task {
  id: string;
  title: string;
  completed: boolean;
  priority: "low" | "normal" | "high";
}

async function createTask(
  request: APIRequestContext,
  token: string,
  title: string,
  priority: Task["priority"] = "normal"
): Promise<Task> {
  const response = await request.post("/api/tasks", {
    data: { title, priority },
    headers: authHeaders(token)
  });
  expect(response.status()).toBe(201);
  const body = await response.json() as { task: Task };
  return body.task;
}

async function deleteTask(request: APIRequestContext, token: string, id: string): Promise<void> {
  await request.delete(`/api/tasks/${encodeURIComponent(id)}`, {
    headers: authHeaders(token)
  });
}

test("health endpoint reports the API is ready", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBeTruthy();
  await expect(response.json()).resolves.toEqual({ status: "ok" });
});

test("requires authentication and scopes task search, filters, and CRUD to the owner", async ({ request }) => {
  const unauthenticated = await request.get("/api/tasks");
  expect(unauthenticated.status()).toBe(401);

  const owner = await signUp(request);
  const otherUser = await signUp(request);
  const highTask = await createTask(request, owner.token, `Regression ${randomUUID()}`, "high");
  const lowTask = await createTask(request, owner.token, `Smoke ${randomUUID()}`, "low");

  try {
    const search = await request.get(`/api/tasks?q=${encodeURIComponent("Regression")}`, {
      headers: authHeaders(owner.token)
    });
    const searchBody = await search.json() as { tasks: Task[] };
    expect(searchBody.tasks.map((task) => task.id)).toEqual([highTask.id]);

    const highPriority = await request.get("/api/tasks?priority=high", {
      headers: authHeaders(owner.token)
    });
    const highBody = await highPriority.json() as { tasks: Task[] };
    expect(highBody.tasks.map((task) => task.id)).toContain(highTask.id);
    expect(highBody.tasks.map((task) => task.id)).not.toContain(lowTask.id);

    const invalidFilter = await request.get("/api/tasks?filter=archived", {
      headers: authHeaders(owner.token)
    });
    expect(invalidFilter.status()).toBe(400);

    const invalidPriority = await request.get("/api/tasks?priority=urgent", {
      headers: authHeaders(owner.token)
    });
    expect(invalidPriority.status()).toBe(400);

    const invalidSearch = await request.get(`/api/tasks?q=${"x".repeat(101)}`, {
      headers: authHeaders(owner.token)
    });
    expect(invalidSearch.status()).toBe(400);

    const otherUsersTasks = await request.get("/api/tasks", {
      headers: authHeaders(otherUser.token)
    });
    const otherBody = await otherUsersTasks.json() as { tasks: Task[] };
    expect(otherBody.tasks).toHaveLength(0);

    const forbiddenUpdate = await request.patch(`/api/tasks/${highTask.id}`, {
      data: { completed: true },
      headers: authHeaders(otherUser.token)
    });
    expect(forbiddenUpdate.status()).toBe(404);

    const completed = await request.patch(`/api/tasks/${highTask.id}`, {
      data: { completed: true },
      headers: authHeaders(owner.token)
    });
    expect(completed.ok()).toBeTruthy();
    await expect(completed.json()).resolves.toMatchObject({
      task: { id: highTask.id, completed: true, priority: "high" }
    });

    const completedTasks = await request.get("/api/tasks?filter=completed", {
      headers: authHeaders(owner.token)
    });
    const completedBody = await completedTasks.json() as { tasks: Task[] };
    expect(completedBody.tasks.map((task) => task.id)).toContain(highTask.id);

    const cleared = await request.delete("/api/tasks?completed=true", {
      headers: authHeaders(owner.token)
    });
    await expect(cleared.json()).resolves.toMatchObject({ deleted: 1 });
    expect(cleared.ok()).toBeTruthy();

    const invalidUpdate = await request.patch("/api/tasks/missing", {
      data: { completed: "yes" },
      headers: authHeaders(owner.token)
    });
    expect(invalidUpdate.status()).toBe(400);

    const missingTask = await request.delete("/api/tasks/missing", {
      headers: authHeaders(owner.token)
    });
    expect(missingTask.status()).toBe(404);
  } finally {
    await deleteTask(request, owner.token, highTask.id);
    await deleteTask(request, owner.token, lowTask.id);
  }
});
