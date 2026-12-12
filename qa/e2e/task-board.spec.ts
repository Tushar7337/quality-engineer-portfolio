import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("adds a task, persists it, completes it, filters it, then clears it", async ({ page }) => {
  const title = `E2E ${randomUUID()}`;
  await page.goto("/");

  await expect(page.getByRole("heading", { name: /task board/i })).toBeVisible();
  await page.getByTestId("task-input").fill(title);
  await page.getByTestId("add-task").click();
  await expect(page.getByTestId("task-title")).toHaveText(title);
  await expect(page.getByTestId("task-count")).toHaveText("1 task left");

  await page.reload();
  await expect(page.getByTestId("task-title")).toHaveText(title);

  await page.getByRole("button", { name: `Complete: ${title}` }).click();
  await expect(page.getByTestId("task-count")).toHaveText("0 tasks left");
  await page.getByTestId("filter-completed").click();
  await expect(page.getByTestId("task-title")).toHaveText(title);

  await page.getByTestId("clear-completed").click();
  await expect(page.getByTestId("empty-state")).toBeVisible();
  await expect(page.getByTestId("task-item")).toHaveCount(0);
});

test("deletes a task from the board", async ({ page }) => {
  const title = `Delete ${randomUUID()}`;
  await page.goto("/");
  await page.getByTestId("task-input").fill(title);
  await page.getByTestId("add-task").click();

  await page.getByRole("button", { name: `Delete: ${title}` }).click();
  await expect(page.getByTestId("task-title")).toHaveCount(0);
});
