import { randomUUID } from "node:crypto";
import { expect, test } from "../fixtures/auth.fixture.js";

test("searches, filters, prioritizes, completes, clears, and deletes tasks", async ({ authenticatedPage: page }) => {

  await test.step("Reject empty and whitespace-only task titles", async () => {
    const taskInput = page.getByTestId("task-input");
    await taskInput.fill("");
    await page.getByTestId("add-task").click();
    expect(await taskInput.evaluate((element) => (element as HTMLInputElement).validity.valueMissing)).toBe(true);
    await expect(page.getByTestId("task-item")).toHaveCount(0);

    await taskInput.fill("   ");
    await page.getByTestId("add-task").click();
    await expect(page.getByTestId("task-error")).toHaveText("Task title is required.");
    await expect(page.getByTestId("task-item")).toHaveCount(0);
  });

  const regressionTitle = `Regression ${randomUUID()}`;
  const smokeTitle = `Smoke ${randomUUID()}`;
  await test.step("Create tasks with different priorities", async () => {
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
  });

  await test.step("Search tasks by title", async () => {
    await page.getByTestId("task-search").fill("Regression");
    await expect(page.getByTestId("task-item")).toHaveCount(1);
    await expect(page.getByTestId("task-title")).toHaveText(regressionTitle);
  });

  await test.step("Filter tasks by priority", async () => {
    await page.getByTestId("task-search").fill("");
    await page.getByTestId("task-priority-filter").selectOption("low");
    await expect(page.getByTestId("task-item")).toHaveCount(1);
    await expect(page.getByTestId("task-title")).toHaveText(smokeTitle);
  });

  await test.step("Complete and clear a task", async () => {
    await page.getByTestId("task-priority-filter").selectOption("all");
    await page.getByTestId("task-status-filter").selectOption("active");
    await page.getByRole("button", { name: `Complete: ${regressionTitle}` }).click();
    await page.getByTestId("task-status-filter").selectOption("completed");
    await expect(page.getByTestId("task-title")).toHaveText(regressionTitle);
    await page.getByTestId("clear-completed").click();
    await expect(page.getByTestId("empty-state")).toBeVisible();
  });

  await test.step("Filter active tasks and delete the remaining task", async () => {
    await page.getByTestId("task-status-filter").selectOption("active");
    await expect(page.getByTestId("task-title")).toHaveText(smokeTitle);
    await page.getByRole("button", { name: `Delete: ${smokeTitle}` }).click();
    await expect(page.getByTestId("empty-state")).toBeVisible();
  });
});
