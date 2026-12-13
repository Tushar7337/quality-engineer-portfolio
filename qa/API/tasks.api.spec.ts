import { randomUUID } from "node:crypto";
import { expect, test } from "../fixtures/auth.fixture.js";
import type { APIRequestContext } from "@playwright/test";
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
  await test.step("Confirm the API health endpoint is ready", async () => {
    const response = await request.get("/api/health");
    expect(response.ok()).toBeTruthy();
    await expect(response.json()).resolves.toEqual({ status: "ok" });
  });
});

test("requires authentication and scopes task search, filters, and CRUD to the owner", async ({
  request,
  authenticatedUser
}) => {
  await test.step("Reject task access without authentication", async () => {
    const unauthenticated = await request.get("/api/tasks");
    expect(unauthenticated.status()).toBe(401);
  });

  const { otherUser, highTask, lowTask } = await test.step(
    "Create a second user and seed tasks for the authenticated owner",
    async () => {
      const otherUser = await signUp(request);
      const highTask = await createTask(request, authenticatedUser.token, `Regression ${randomUUID()}`, "high");
      const lowTask = await createTask(request, authenticatedUser.token, `Smoke ${randomUUID()}`, "low");
      return { otherUser, highTask, lowTask };
    }
  );

  try {
    await test.step("Search tasks and filter results by priority", async () => {
      const search = await request.get(`/api/tasks?q=${encodeURIComponent("Regression")}`, {
        headers: authHeaders(authenticatedUser.token)
      });
      const searchBody = await search.json() as { tasks: Task[] };
      expect(searchBody.tasks.map((task) => task.id)).toEqual([highTask.id]);

      const highPriority = await request.get("/api/tasks?priority=high", {
        headers: authHeaders(authenticatedUser.token)
      });
      const highBody = await highPriority.json() as { tasks: Task[] };
      expect(highBody.tasks.map((task) => task.id)).toContain(highTask.id);
      expect(highBody.tasks.map((task) => task.id)).not.toContain(lowTask.id);
    });

    await test.step("Reject invalid filters, priority, and oversized search text", async () => {
      const invalidFilter = await request.get("/api/tasks?filter=archived", {
        headers: authHeaders(authenticatedUser.token)
      });
      expect(invalidFilter.status()).toBe(400);

      const invalidPriority = await request.get("/api/tasks?priority=urgent", {
        headers: authHeaders(authenticatedUser.token)
      });
      expect(invalidPriority.status()).toBe(400);

      const invalidSearch = await request.get(`/api/tasks?q=${"x".repeat(101)}`, {
        headers: authHeaders(authenticatedUser.token)
      });
      expect(invalidSearch.status()).toBe(400);
    });

    await test.step("Keep task lists and updates scoped to their owner", async () => {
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
    });

    await test.step("Complete a task and return it in the completed filter", async () => {
      const completed = await request.patch(`/api/tasks/${highTask.id}`, {
        data: { completed: true },
        headers: authHeaders(authenticatedUser.token)
      });
      expect(completed.ok()).toBeTruthy();
      await expect(completed.json()).resolves.toMatchObject({
        task: { id: highTask.id, completed: true, priority: "high" }
      });

      const completedTasks = await request.get("/api/tasks?filter=completed", {
        headers: authHeaders(authenticatedUser.token)
      });
      const completedBody = await completedTasks.json() as { tasks: Task[] };
      expect(completedBody.tasks.map((task) => task.id)).toContain(highTask.id);
    });

    await test.step("Reject invalid task creation, updates, and deletion", async () => {
      const emptyTitle = await request.post("/api/tasks", {
        data: { title: "   ", priority: "normal" },
        headers: authHeaders(authenticatedUser.token)
      });
      expect(emptyTitle.status()).toBe(400);

      const oversizedTitle = await request.post("/api/tasks", {
        data: { title: "x".repeat(101), priority: "normal" },
        headers: authHeaders(authenticatedUser.token)
      });
      expect(oversizedTitle.status()).toBe(400);

      const invalidPriority = await request.post("/api/tasks", {
        data: { title: "Invalid priority", priority: "urgent" },
        headers: authHeaders(authenticatedUser.token)
      });
      expect(invalidPriority.status()).toBe(400);

      const invalidUpdate = await request.patch("/api/tasks/missing", {
        data: { completed: "yes" },
        headers: authHeaders(authenticatedUser.token)
      });
      expect(invalidUpdate.status()).toBe(400);

      const missingTask = await request.delete("/api/tasks/missing", {
        headers: authHeaders(authenticatedUser.token)
      });
      expect(missingTask.status()).toBe(404);
    });

    await test.step("Clear completed tasks", async () => {
      const cleared = await request.delete("/api/tasks?completed=true", {
        headers: authHeaders(authenticatedUser.token)
      });
      expect(cleared.ok()).toBeTruthy();
      await expect(cleared.json()).resolves.toMatchObject({ deleted: 1 });
    });
  } finally {
    await test.step("Clean up seeded tasks", async () => {
      await deleteTask(request, authenticatedUser.token, highTask.id);
      await deleteTask(request, authenticatedUser.token, lowTask.id);
    });
  }
});
