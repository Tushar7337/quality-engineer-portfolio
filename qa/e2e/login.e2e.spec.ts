import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("shows invalid credentials and signs in an existing account", async ({ page, request }) => {
  const email = `${randomUUID()}@example.test`;
  const password = "DemoPass123!";
  const registration = await request.post("/api/auth/signup", {
    data: { displayName: "Browser Login Tester", email, password }
  });
  expect(registration.status()).toBe(201);

  await page.goto("/");
  await page.getByTestId("auth-email").fill(email);
  await page.getByTestId("auth-password").fill("IncorrectPass123!");
  await page.getByTestId("auth-submit").click();
  await expect(page.getByTestId("auth-error")).toHaveText("Email or password is incorrect.");

  await page.getByTestId("auth-password").fill(password);
  await page.getByTestId("auth-submit").click();
  await expect(page.getByTestId("task-app")).toBeVisible();
  await page.getByTestId("signout-button").click();
  await expect(page.getByTestId("auth-heading")).toHaveText("Welcome back");
});
