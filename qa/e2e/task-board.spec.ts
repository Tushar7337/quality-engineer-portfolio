import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

async function signUp(page: Page): Promise<{ email: string; password: string }> {
  const email = `${randomUUID()}@example.test`;
  const password = "DemoPass123!";
  await page.goto("/");
  await page.getByTestId("switch-auth-mode").click();
  await page.getByTestId("signup-name").fill("Browser Tester");
  await page.getByTestId("auth-email").fill(email);
  await page.getByTestId("auth-password").fill(password);
  await page.getByTestId("signup-confirm-password").fill(password);
  await page.getByTestId("auth-submit").click();
  await expect(page.getByTestId("task-app")).toBeVisible();
  return { email, password };
}

test("validates signup, toggles password visibility, signs in, and persists the session", async ({ page }) => {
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

  await page.getByTestId("auth-email").fill(email);
  await page.getByTestId("auth-password").fill("IncorrectPass123!");
  await page.getByTestId("auth-submit").click();
  await expect(page.getByTestId("auth-error")).toHaveText("Email or password is incorrect.");

  await page.getByTestId("auth-password").fill(password);
  await page.getByTestId("auth-submit").click();
  await expect(page.getByTestId("task-app")).toBeVisible();
});

test("searches, filters, prioritizes, completes, clears, and deletes tasks", async ({ page }) => {
  await signUp(page);

  const regressionTitle = `Regression ${randomUUID()}`;
  const smokeTitle = `Smoke ${randomUUID()}`;
  await page.getByTestId("task-input").fill(regressionTitle);
  await page.getByTestId("task-priority").selectOption("high");
  await page.getByTestId("add-task").click();
  const regressionTask = page.getByTestId("task-item").filter({ hasText: regressionTitle });
  await expect(regressionTask).toBeVisible();
  await expect(regressionTask.getByTestId("task-priority-value")).toHaveText("high");

  await page.getByTestId("task-input").fill(smokeTitle);
  await page.getByTestId("task-priority").selectOption("low");
  await page.getByTestId("add-task").click();
  await expect(page.getByTestId("task-item")).toHaveCount(2);

  await page.getByTestId("task-search").fill("Regression");
  await expect(page.getByTestId("task-item")).toHaveCount(1);
  await expect(page.getByTestId("task-title")).toHaveText(regressionTitle);

  await page.getByTestId("task-search").fill("");
  await page.getByTestId("task-priority-filter").selectOption("low");
  await expect(page.getByTestId("task-item")).toHaveCount(1);
  await expect(page.getByTestId("task-title")).toHaveText(smokeTitle);

  await page.getByTestId("task-priority-filter").selectOption("all");
  await page.getByTestId("task-status-filter").selectOption("active");
  await page.getByRole("button", { name: `Complete: ${regressionTitle}` }).click();
  await page.getByTestId("task-status-filter").selectOption("completed");
  await expect(page.getByTestId("task-title")).toHaveText(regressionTitle);
  await page.getByTestId("clear-completed").click();
  await expect(page.getByTestId("empty-state")).toBeVisible();

  await page.getByTestId("task-status-filter").selectOption("active");
  await expect(page.getByTestId("task-title")).toHaveText(smokeTitle);
  await page.getByRole("button", { name: `Delete: ${smokeTitle}` }).click();
  await expect(page.getByTestId("empty-state")).toBeVisible();
});
