import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";

interface Task {
  id: string;
  title: string;
  completed: boolean;
}

async function createTask(request: APIRequestContext, title: string): Promise<Task> {
  const response = await request.post("/api/tasks", { data: { title } });
  expect(response.status()).toBe(201);
  const body = await response.json() as { task: Task };
  return body.task;
}

async function deleteTask(request: APIRequestContext, id: string): Promise<void> {
  await request.delete(`/api/tasks/${encodeURIComponent(id)}`);
}

test("health endpoint reports the API is ready", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBeTruthy();
  await expect(response.json()).resolves.toEqual({ status: "ok" });
});

test("creates tasks with trimmed titles", async ({ request }) => {
  const title = `API ${randomUUID()}`;
  const response = await request.post("/api/tasks", { data: { title: `  ${title}  ` } });
  expect(response.status()).toBe(201);

  const body = await response.json() as { task: Task };
  expect(body.task).toMatchObject({ title, completed: false });
  await deleteTask(request, body.task.id);
});

test("rejects empty and overlong task titles", async ({ request }) => {
  const emptyResponse = await request.post("/api/tasks", { data: { title: "   " } });
  expect(emptyResponse.status()).toBe(400);
  await expect(emptyResponse.json()).resolves.toMatchObject({ error: "Task title is required." });

  const longResponse = await request.post("/api/tasks", { data: { title: "x".repeat(101) } });
  expect(longResponse.status()).toBe(400);
  await expect(longResponse.json()).resolves.toMatchObject({
    error: "Task title must be 100 characters or fewer."
  });
});

test("filters tasks and clears only completed tasks", async ({ request }) => {
  const active = await createTask(request, `Active ${randomUUID()}`);
  const completed = await createTask(request, `Completed ${randomUUID()}`);

  try {
    const updateResponse = await request.patch(`/api/tasks/${completed.id}`, {
      data: { completed: true }
    });
    expect(updateResponse.ok()).toBeTruthy();

    const activeResponse = await request.get("/api/tasks?filter=active");
    const activeBody = await activeResponse.json() as { tasks: Task[] };
    expect(activeBody.tasks.map((task) => task.id)).toContain(active.id);
    expect(activeBody.tasks.map((task) => task.id)).not.toContain(completed.id);

    const completedResponse = await request.get("/api/tasks?filter=completed");
    const completedBody = await completedResponse.json() as { tasks: Task[] };
    expect(completedBody.tasks.map((task) => task.id)).toContain(completed.id);
    expect(completedBody.tasks.map((task) => task.id)).not.toContain(active.id);

    const clearResponse = await request.delete("/api/tasks?completed=true");
    expect(clearResponse.ok()).toBeTruthy();
    await expect(clearResponse.json()).resolves.toMatchObject({ deleted: 1 });

    const activeAfterClear = await request.get("/api/tasks?filter=all");
    const remaining = await activeAfterClear.json() as { tasks: Task[] };
    expect(remaining.tasks.map((task) => task.id)).toContain(active.id);
    expect(remaining.tasks.map((task) => task.id)).not.toContain(completed.id);
  } finally {
    await deleteTask(request, active.id);
    await deleteTask(request, completed.id);
  }
});

test("validates filters, updates, and missing task IDs", async ({ request }) => {
  const invalidFilter = await request.get("/api/tasks?filter=archived");
  expect(invalidFilter.status()).toBe(400);

  const invalidUpdate = await request.patch("/api/tasks/missing", { data: { completed: "yes" } });
  expect(invalidUpdate.status()).toBe(400);

  const missingTask = await request.delete("/api/tasks/missing");
  expect(missingTask.status()).toBe(404);
});
