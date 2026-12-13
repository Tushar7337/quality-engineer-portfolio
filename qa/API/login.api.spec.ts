import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { authHeaders, signUp, testPassword } from "./auth.helper.js";

test("authenticates, returns the current user, and revokes signed-out sessions", async ({ request }) => {
  const email = `${randomUUID()}@example.test`;
  const account = await signUp(request, email);

  const wrongPassword = await request.post("/api/auth/signin", {
    data: { email, password: "NotThePassword123!" }
  });
  expect(wrongPassword.status()).toBe(401);

  const signedIn = await request.post("/api/auth/signin", {
    data: { email: email.toUpperCase(), password: testPassword }
  });
  expect(signedIn.ok()).toBeTruthy();
  const session = await signedIn.json() as typeof account;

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
