import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("validates signup, toggles password visibility, and persists the new session", async ({ page }) => {
  const email = `${randomUUID()}@example.test`;
  const password = "DemoPass123!";
  await page.goto("/");
  await expect(page.getByTestId("auth-heading")).toHaveText("Welcome back");

  await page.getByTestId("switch-auth-mode").click();
  await page.getByTestId("signup-name").fill("Browser Tester");
  await page.getByTestId("auth-email").fill(email);
  await page.getByTestId("auth-password").fill(password);
  await page.getByTestId("signup-confirm-password").fill("DifferentPass123!");

  await page.getByTestId("toggle-password").click();
  await expect(page.getByTestId("auth-password")).toHaveAttribute("type", "text");
  await page.getByTestId("toggle-password").click();
  await expect(page.getByTestId("auth-password")).toHaveAttribute("type", "password");
  await page.getByTestId("auth-submit").click();
  await expect(page.getByTestId("auth-error")).toHaveText("Passwords do not match.");

  await page.getByTestId("signup-confirm-password").fill(password);
  await page.getByTestId("auth-submit").click();
  await expect(page.getByTestId("signed-in-name")).toHaveText("Browser Tester");

  await page.reload();
  await expect(page.getByTestId("task-app")).toBeVisible();
  await page.getByTestId("signout-button").click();
  await expect(page.getByTestId("auth-heading")).toHaveText("Welcome back");
});
