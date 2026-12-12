import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";

interface User {
  id: string;
  displayName: string;
  email: string;
}

interface Task {
  id: string;
  title: string;
  completed: boolean;
  priority: "low" | "normal" | "high";
}

interface AuthResponse {
  user: User;
  token: string;
}

async function signUp(
  request: APIRequestContext,
  email = `${randomUUID()}@example.test`
): Promise<AuthResponse> {
  const response = await request.post("/api/auth/signup", {
    data: { displayName: "Quality Tester", email, password: "DemoPass123!" }
  });
  expect(response.status()).toBe(201);
  return await response.json() as AuthResponse;
}

function authHeaders(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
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

test("validates signup data and rejects duplicate email addresses", async ({ request }) => {
  const invalidName = await request.post("/api/auth/signup", {
    data: { displayName: " ", email: "valid@example.test", password: "DemoPass123!" }
  });
  expect(invalidName.status()).toBe(400);

  const invalidEmail = await request.post("/api/auth/signup", {
    data: { displayName: "Tester", email: "invalid", password: "DemoPass123!" }
  });
  expect(invalidEmail.status()).toBe(400);

  const shortPassword = await request.post("/api/auth/signup", {
    data: { displayName: "Tester", email: "valid@example.test", password: "short" }
  });
  expect(shortPassword.status()).toBe(400);

  const email = `${randomUUID()}@example.test`;
  const account = await signUp(request, email);
  expect(account.user).toMatchObject({ displayName: "Quality Tester", email });
  expect(account.token).toBeTruthy();
  expect(account).not.toHaveProperty("password");

  const duplicate = await request.post("/api/auth/signup", {
    data: { displayName: "Another Tester", email: email.toUpperCase(), password: "DemoPass123!" }
  });
  expect(duplicate.status()).toBe(409);
});

test("authenticates, returns the current user, and revokes signed-out sessions", async ({ request }) => {
  const email = `${randomUUID()}@example.test`;
  const account = await signUp(request, email);

  const wrongPassword = await request.post("/api/auth/signin", {
    data: { email, password: "NotThePassword123!" }
  });
  expect(wrongPassword.status()).toBe(401);

  const signedIn = await request.post("/api/auth/signin", {
    data: { email: email.toUpperCase(), password: "DemoPass123!" }
  });
  expect(signedIn.ok()).toBeTruthy();
  const session = await signedIn.json() as AuthResponse;

  const currentUser = await request.get("/api/auth/me", {
    headers: authHeaders(session.token)
  });
  expect(currentUser.ok()).toBeTruthy();
  await expect(currentUser.json()).resolves.toMatchObject({ user: account.user });

  const signedOut = await request.post("/api/auth/signout", {
    headers: authHeaders(session.token)
  });
  expect(signedOut.ok()).toBeTruthy();

  const revokedSession = await request.get("/api/auth/me", {
    headers: authHeaders(session.token)
  });
  expect(revokedSession.status()).toBe(401);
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
