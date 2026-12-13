import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { signUp, testPassword } from "./auth.helper.js";

test("validates signup data and rejects duplicate email addresses", async ({ request }) => {
  await test.step("Reject invalid names, emails, and passwords", async () => {
    const invalidName = await request.post("/api/auth/signup", {
      data: { displayName: " ", email: "valid@example.test", password: testPassword }
    });
    expect(invalidName.status()).toBe(400);

    const invalidEmail = await request.post("/api/auth/signup", {
      data: { displayName: "Tester", email: "invalid", password: testPassword }
    });
    expect(invalidEmail.status()).toBe(400);

    const shortPassword = await request.post("/api/auth/signup", {
      data: { displayName: "Tester", email: "valid@example.test", password: "short" }
    });
    expect(shortPassword.status()).toBe(400);
  });

  const email = `${randomUUID()}@example.test`;
  await test.step("Create an account without exposing its password", async () => {
    const account = await signUp(request, email);
    expect(account.user).toMatchObject({ displayName: "Quality Tester", email });
    expect(account.token).toBeTruthy();
    expect(account).not.toHaveProperty("password");
  });

  await test.step("Reject a duplicate email regardless of letter case", async () => {
    const duplicate = await request.post("/api/auth/signup", {
      data: { displayName: "Another Tester", email: email.toUpperCase(), password: testPassword }
    });
    expect(duplicate.status()).toBe(409);
  });
});
