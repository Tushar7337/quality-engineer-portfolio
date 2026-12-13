import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("shows invalid credentials and signs in an existing account", async ({ page, request }) => {
  const email = `${randomUUID()}@example.test`;
  const password = "DemoPass123!";

  await test.step("Create an account for the login test", async () => {
    const registration = await request.post("/api/auth/signup", {
      data: { displayName: "Browser Login Tester", email, password }
    });
    expect(registration.status()).toBe(201);
  });

  await test.step("Reject a malformed email using browser validation", async () => {
    await page.goto("/");
    const emailInput = page.getByTestId("auth-email");
    await emailInput.fill("not-an-email");
    await page.getByTestId("auth-password").fill(password);
    await page.getByTestId("auth-submit").click();
    expect(await emailInput.evaluate((element) => (element as HTMLInputElement).validity.typeMismatch)).toBe(true);
  });

  await test.step("Reject an incorrect password", async () => {
    await page.getByTestId("auth-email").fill(email);
    await page.getByTestId("auth-password").fill("IncorrectPass123!");
    await page.getByTestId("auth-submit").click();
    await expect(page.getByTestId("auth-error")).toHaveText("Email or password is incorrect.");
  });

  await test.step("Sign in with valid credentials", async () => {
    await page.getByTestId("auth-password").fill(password);
    await page.getByTestId("auth-submit").click();
    await expect(page.getByTestId("task-app")).toBeVisible();
  });

  await test.step("Sign out", async () => {
    await page.getByTestId("signout-button").click();
    await expect(page.getByTestId("auth-heading")).toHaveText("Welcome back");
  });
});
