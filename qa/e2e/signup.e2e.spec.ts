import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("validates signup, toggles password visibility, and persists the new session", async ({ page }) => {
  const email = `${randomUUID()}@example.test`;
  const password = "DemoPass123!";
  await test.step("Open the signup form", async () => {
    await page.goto("/");
    await expect(page.getByTestId("auth-heading")).toHaveText("Welcome back");

    await page.getByTestId("switch-auth-mode").click();
    await expect(page.getByTestId("auth-heading")).toHaveText("Create your account");
    await page.getByTestId("signup-name").fill("Browser Tester");
  });

  await test.step("Reject malformed email and too-short password values", async () => {
    const emailInput = page.getByTestId("auth-email");
    await emailInput.fill("not-an-email");
    await page.getByTestId("auth-password").fill(password);
    await page.getByTestId("signup-confirm-password").fill(password);
    await page.getByTestId("auth-submit").click();
    expect(await emailInput.evaluate((element) => (element as HTMLInputElement).validity.typeMismatch)).toBe(true);

    await emailInput.fill(email);
    const passwordInput = page.getByTestId("auth-password");
    await passwordInput.fill("short");
    await page.getByTestId("signup-confirm-password").fill("short");
    await page.getByTestId("auth-submit").click();
    expect(await passwordInput.evaluate((element) => (element as HTMLInputElement).validity.tooShort)).toBe(true);
  });

  await test.step("Toggle password visibility and reject mismatched passwords", async () => {
    await page.getByTestId("auth-password").fill(password);
    await page.getByTestId("signup-confirm-password").fill("DifferentPass123!");

    await page.getByTestId("toggle-password").click();
    await expect(page.getByTestId("auth-password")).toHaveAttribute("type", "text");
    await page.getByTestId("toggle-password").click();
    await expect(page.getByTestId("auth-password")).toHaveAttribute("type", "password");
    await page.getByTestId("auth-submit").click();
    await expect(page.getByTestId("auth-error")).toHaveText("Passwords do not match.");
  });

  await test.step("Create an account with matching passwords", async () => {
    await page.getByTestId("signup-confirm-password").fill(password);
    await page.getByTestId("auth-submit").click();
    await expect(page.getByTestId("signed-in-name")).toHaveText("Browser Tester");
  });

  await test.step("Persist the session after reload and sign out", async () => {
    await page.reload();
    await expect(page.getByTestId("task-app")).toBeVisible();
    await page.getByTestId("signout-button").click();
    await expect(page.getByTestId("auth-heading")).toHaveText("Welcome back");
  });
});
