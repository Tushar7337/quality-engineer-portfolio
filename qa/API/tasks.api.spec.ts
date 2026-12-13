import { randomUUID } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "../fixtures/auth.fixture.js";
import { authHeaders, signUp } from "./auth.helper.js";

interface Task {
  id: string;
  title: string;
  completed: boolean;
  priority: "low" | "normal" | "high";
}

interface TaskListResponse {
  tasks: Task[];
}

async function createTask(
  request: APIRequestContext,
  token: string,
  title: string,
  priority?: Task["priority"]
): Promise<Task> {
  const response = await request.post("/api/tasks", {
    data: priority === undefined ? { title } : { title, priority },
    headers: authHeaders(token)
  });
  expect(response.status()).toBe(201);

  const body = await response.json() as { task: Task };
  expect(body.task).toMatchObject({
    id: expect.any(String),
    title: title.trim(),
    completed: false,
    priority: priority ?? "normal"
  });
  return body.task;
}

async function deleteTask(request: APIRequestContext, token: string, id: string): Promise<void> {
  const response = await request.delete(`/api/tasks/${encodeURIComponent(id)}`, {
    headers: authHeaders(token)
  });
  expect(response.status()).toBe(200);
  await expect(response.json()).resolves.toEqual({ deleted: true });
}

async function listTasks(
  request: APIRequestContext,
  token: string,
  query = ""
): Promise<Task[]> {
  const response = await request.get(`/api/tasks${query}`, {
    headers: authHeaders(token)
  });
  expect(response.status()).toBe(200);
  const body = await response.json() as TaskListResponse;
  expect(body).toHaveProperty("tasks");
  return body.tasks;
}

test("health endpoint reports the API is ready", async ({ request }) => {
  await test.step("Confirm the API health endpoint is ready", async () => {
    const response = await request.get("/api/health");
    expect(response.status()).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: "ok" });
  });
});

test("rejects unauthenticated task operations", async ({ request }) => {
  await test.step("Require authentication for task reads and writes", async () => {
    const responses = await Promise.all([
      request.get("/api/tasks"),
      request.post("/api/tasks", { data: { title: "Unauthorized task" } }),
      request.patch("/api/tasks/missing", { data: { completed: true } }),
      request.delete("/api/tasks/missing")
    ]);

    for (const response of responses) {
      expect(response.status()).toBe(401);
      await expect(response.json()).resolves.toMatchObject({
        error: "Sign in is required."
      });
    }
  });
});

test("creates tasks with trimmed titles, default priority, and maximum allowed length", async ({
  request,
  authenticatedUser
}) => {
  const created: Task[] = [];

  try {
    await test.step("Trim the title and use normal priority when omitted", async () => {
      const task = await createTask(
        request,
        authenticatedUser.token,
        `  Default priority ${randomUUID()}  `
      );
      created.push(task);
      expect(task.priority).toBe("normal");
    });

    await test.step("Accept a title at the 100-character limit and valid priorities", async () => {
      const boundaryTitle = randomUUID().padEnd(100, "x");
      const highTask = await createTask(request, authenticatedUser.token, boundaryTitle, "high");
      created.push(highTask);
      expect(highTask.title).toHaveLength(100);

      const lowTask = await createTask(
        request,
        authenticatedUser.token,
        `Low priority ${randomUUID()}`,
        "low"
      );
      created.push(lowTask);

      const visibleTasks = await listTasks(request, authenticatedUser.token);
      expect(visibleTasks.map(({ id }) => id)).toEqual(
        expect.arrayContaining(created.map(({ id }) => id))
      );
    });
  } finally {
    await test.step("Delete tasks created by this test", async () => {
      for (const task of created) {
        await deleteTask(request, authenticatedUser.token, task.id);
      }
    });
  }
});

test("rejects invalid task creation and reports validation errors", async ({
  request,
  authenticatedUser
}) => {
  await test.step("Reject empty, whitespace-only, and overlong titles", async () => {
    const cases = [
      { data: { title: "" }, error: "Task title is required." },
      { data: { title: "   " }, error: "Task title is required." },
      { data: { title: "x".repeat(101) }, error: "Task title must be 100 characters or fewer." }
    ];

    for (const scenario of cases) {
      const response = await request.post("/api/tasks", {
        data: scenario.data,
        headers: authHeaders(authenticatedUser.token)
      });
      expect(response.status()).toBe(400);
      await expect(response.json()).resolves.toEqual({ error: scenario.error });
    }
  });

  await test.step("Reject unsupported priorities", async () => {
    const response = await request.post("/api/tasks", {
      data: { title: "Invalid priority", priority: "urgent" },
      headers: authHeaders(authenticatedUser.token)
    });
    expect(response.status()).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Priority must be low, normal, or high."
    });
  });
});

test("searches case-insensitively and filters tasks by status and priority", async ({
  request,
  authenticatedUser
}) => {
  const marker = randomUUID();
  const created: Task[] = [];

  try {
    const highTask = await createTask(
      request,
      authenticatedUser.token,
      `Regression ${marker}`,
      "high"
    );
    created.push(highTask);
    const lowTask = await createTask(
      request,
      authenticatedUser.token,
      `Smoke ${marker}`,
      "low"
    );
    created.push(lowTask);

    await test.step("Search task titles without matching letter case", async () => {
      const results = await listTasks(
        request,
        authenticatedUser.token,
        `?q=${encodeURIComponent(`REGRESSION ${marker}`)}`
      );
      expect(results.map(({ id }) => id)).toEqual([highTask.id]);
    });

    await test.step("Filter by priority and active status", async () => {
      const highPriority = await listTasks(request, authenticatedUser.token, "?priority=high");
      expect(highPriority.map(({ id }) => id)).toContain(highTask.id);
      expect(highPriority.map(({ id }) => id)).not.toContain(lowTask.id);

      const activeTasks = await listTasks(request, authenticatedUser.token, "?filter=active");
      expect(activeTasks.map(({ id }) => id)).toEqual(
        expect.arrayContaining([highTask.id, lowTask.id])
      );
    });

    await test.step("Return no tasks for an unmatched search", async () => {
      const results = await listTasks(
        request,
        authenticatedUser.token,
        `?q=${encodeURIComponent(`missing-${randomUUID()}`)}`
      );
      expect(results).toEqual([]);
    });
  } finally {
    await test.step("Delete tasks created by this test", async () => {
      for (const task of created) {
        await deleteTask(request, authenticatedUser.token, task.id);
      }
    });
  }
});

test("rejects invalid task filters and oversized search text", async ({
  request,
  authenticatedUser
}) => {
  await test.step("Reject unsupported filter values and search text over 100 characters", async () => {
    const cases = [
      {
        query: "?filter=archived",
        error: "Filter must be all, active, or completed."
      },
      {
        query: "?priority=urgent",
        error: "Priority must be all, low, normal, or high."
      },
      {
        query: `?q=${"x".repeat(101)}`,
        error: "Search text must be 100 characters or fewer."
      }
    ];

    for (const scenario of cases) {
      const response = await request.get(`/api/tasks${scenario.query}`, {
        headers: authHeaders(authenticatedUser.token)
      });
      expect(response.status()).toBe(400);
      await expect(response.json()).resolves.toEqual({ error: scenario.error });
    }
  });
});

test("updates task completion and includes it in the matching status filter", async ({
  request,
  authenticatedUser
}) => {
  const task = await createTask(
    request,
    authenticatedUser.token,
    `Completion ${randomUUID()}`,
    "high"
  );

  try {
    await test.step("Mark the task complete and return it in completed results", async () => {
      const completed = await request.patch(`/api/tasks/${encodeURIComponent(task.id)}`, {
        data: { completed: true },
        headers: authHeaders(authenticatedUser.token)
      });
      expect(completed.status()).toBe(200);
      await expect(completed.json()).resolves.toMatchObject({
        task: { id: task.id, title: task.title, completed: true, priority: "high" }
      });

      const completedTasks = await listTasks(
        request,
        authenticatedUser.token,
        "?filter=completed"
      );
      expect(completedTasks.map(({ id }) => id)).toContain(task.id);

      const activeTasks = await listTasks(request, authenticatedUser.token, "?filter=active");
      expect(activeTasks.map(({ id }) => id)).not.toContain(task.id);
    });

    await test.step("Mark the task active again", async () => {
      const activated = await request.patch(`/api/tasks/${encodeURIComponent(task.id)}`, {
        data: { completed: false },
        headers: authHeaders(authenticatedUser.token)
      });
      expect(activated.status()).toBe(200);
      await expect(activated.json()).resolves.toMatchObject({
        task: { id: task.id, completed: false }
      });
    });
  } finally {
    await test.step("Delete the task created by this test", async () => {
      await deleteTask(request, authenticatedUser.token, task.id);
    });
  }
});

test("clears completed tasks without deleting active tasks", async ({
  request,
  authenticatedUser
}) => {
  let activeTask: Task | undefined;

  try {
    const taskToComplete = await createTask(
      request,
      authenticatedUser.token,
      `Completed ${randomUUID()}`
    );
    activeTask = await createTask(
      request,
      authenticatedUser.token,
      `Active ${randomUUID()}`
    );

    await test.step("Complete one task and clear completed tasks", async () => {
      const update = await request.patch(`/api/tasks/${encodeURIComponent(taskToComplete.id)}`, {
        data: { completed: true },
        headers: authHeaders(authenticatedUser.token)
      });
      expect(update.status()).toBe(200);

      const cleared = await request.delete("/api/tasks?completed=true", {
        headers: authHeaders(authenticatedUser.token)
      });
      expect(cleared.status()).toBe(200);
      await expect(cleared.json()).resolves.toEqual({ deleted: 1 });
    });

    await test.step("Verify the completed task is gone and the active task remains", async () => {
      const remainingTasks = await listTasks(request, authenticatedUser.token);
      expect(remainingTasks.map(({ id }) => id)).toEqual([activeTask?.id]);
      expect(remainingTasks[0]).toMatchObject({ completed: false, title: activeTask?.title });

      const clearWithoutConfirmation = await request.delete("/api/tasks", {
        headers: authHeaders(authenticatedUser.token)
      });
      expect(clearWithoutConfirmation.status()).toBe(400);
      await expect(clearWithoutConfirmation.json()).resolves.toEqual({
        error: "Use completed=true to clear completed tasks."
      });
    });
  } finally {
    await test.step("Delete the remaining active task", async () => {
      if (activeTask) {
        await deleteTask(request, authenticatedUser.token, activeTask.id);
      }
    });
  }
});

test("keeps task reads, updates, and deletes scoped to their owner", async ({
  request,
  authenticatedUser
}) => {
  let task: Task | undefined;
  let otherUser: Awaited<ReturnType<typeof signUp>> | undefined;

  try {
    const ownerTask = await createTask(
      request,
      authenticatedUser.token,
      `Private task ${randomUUID()}`
    );
    task = ownerTask;
    const secondUser = await signUp(request);
    otherUser = secondUser;

    await test.step("Hide the owner's tasks from another user", async () => {
      const otherUsersTasks = await listTasks(request, secondUser.token);
      expect(otherUsersTasks).toEqual([]);
    });

    await test.step("Reject another user's update and delete attempts", async () => {
      const forbiddenUpdate = await request.patch(`/api/tasks/${encodeURIComponent(ownerTask.id)}`, {
        data: { completed: true },
        headers: authHeaders(secondUser.token)
      });
      expect(forbiddenUpdate.status()).toBe(404);
      await expect(forbiddenUpdate.json()).resolves.toEqual({ error: "Task not found." });

      const forbiddenDelete = await request.delete(`/api/tasks/${encodeURIComponent(ownerTask.id)}`, {
        headers: authHeaders(secondUser.token)
      });
      expect(forbiddenDelete.status()).toBe(404);
      await expect(forbiddenDelete.json()).resolves.toEqual({ error: "Task not found." });

      const ownerTasks = await listTasks(request, authenticatedUser.token);
      expect(ownerTasks).toContainEqual(ownerTask);
    });
  } finally {
    await test.step("Revoke the second user's token and delete the owner's task", async () => {
      if (otherUser) {
        const signedOut = await request.post("/api/auth/signout", {
          headers: authHeaders(otherUser.token)
        });
        expect(signedOut.status()).toBe(200);
        await expect(signedOut.json()).resolves.toEqual({ signedOut: true });
      }
      if (task) {
        await deleteTask(request, authenticatedUser.token, task.id);
      }
    });
  }
});

test("rejects invalid updates and reports missing tasks", async ({
  request,
  authenticatedUser
}) => {
  await test.step("Reject a non-boolean completion value", async () => {
    const invalidUpdate = await request.patch("/api/tasks/missing", {
      data: { completed: "yes" },
      headers: authHeaders(authenticatedUser.token)
    });
    expect(invalidUpdate.status()).toBe(400);
    await expect(invalidUpdate.json()).resolves.toEqual({
      error: "Completed must be a boolean."
    });
  });

  await test.step("Return not found when updating or deleting an unknown task", async () => {
    const missingUpdate = await request.patch("/api/tasks/missing", {
      data: { completed: true },
      headers: authHeaders(authenticatedUser.token)
    });
    expect(missingUpdate.status()).toBe(404);
    await expect(missingUpdate.json()).resolves.toEqual({ error: "Task not found." });

    const missingDelete = await request.delete("/api/tasks/missing", {
      headers: authHeaders(authenticatedUser.token)
    });
    expect(missingDelete.status()).toBe(404);
    await expect(missingDelete.json()).resolves.toEqual({ error: "Task not found." });
  });
});
