import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { authHeaders, signUp, testPassword } from "./auth.helper.js";

test("authenticates, returns the current user, and revokes signed-out sessions", async ({ request }) => {
  const email = `${randomUUID()}@example.test`;
  const account = await test.step("Create an account to authenticate", async () => signUp(request, email));

  await test.step("Reject malformed email and incorrect password", async () => {
    const invalidEmail = await request.post("/api/auth/signin", {
      data: { email: "invalid", password: testPassword }
    });
    expect(invalidEmail.status()).toBe(400);

    const wrongPassword = await request.post("/api/auth/signin", {
      data: { email, password: "NotThePassword123!" }
    });
    expect(wrongPassword.status()).toBe(401);
  });

  const session = await test.step("Sign in successfully with a case-insensitive email", async () => {
    const signedIn = await request.post("/api/auth/signin", {
      data: { email: email.toUpperCase(), password: testPassword }
    });
    expect(signedIn.ok()).toBeTruthy();
    return await signedIn.json() as typeof account;
  });

  await test.step("Return the authenticated user for the active session", async () => {
    const currentUser = await request.get("/api/auth/me", {
      headers: authHeaders(session.token)
    });
    expect(currentUser.ok()).toBeTruthy();
    await expect(currentUser.json()).resolves.toMatchObject({ user: account.user });
  });

  await test.step("Sign out and reject the revoked session", async () => {
    const signedOut = await request.post("/api/auth/signout", {
      headers: authHeaders(session.token)
    });
    expect(signedOut.ok()).toBeTruthy();

    const revokedSession = await request.get("/api/auth/me", {
      headers: authHeaders(session.token)
    });
    expect(revokedSession.status()).toBe(401);
  });
});
