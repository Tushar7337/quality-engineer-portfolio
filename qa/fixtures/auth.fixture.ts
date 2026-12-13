import { expect, test as base, type Page } from "@playwright/test";
import { authHeaders, signUp, type AuthResponse } from "../API/auth.helper.js";

type AuthFixtures = {
  authenticatedUser: AuthResponse;
  authenticatedPage: Page;
};

export const test = base.extend<AuthFixtures>({
  authenticatedUser: async ({ request }, use) => {
    const account = await base.step("Fixture: create test account and authentication token", async () =>
      signUp(request)
    );

    try {
      await use(account);
    } finally {
      await base.step("Fixture: revoke the test authentication token", async () => {
        const signedOut = await request.post("/api/auth/signout", {
          headers: authHeaders(account.token)
        });
        expect(signedOut.status()).toBe(200);
        await expect(signedOut.json()).resolves.toEqual({ signedOut: true });
      });
    }
  },

  authenticatedPage: async ({ page, authenticatedUser }, use) => {
    await base.step("Fixture: load the browser with the authenticated session", async () => {
      await page.goto("/");
      await page.evaluate((token) => {
        window.sessionStorage.setItem("quality-lab-session", token);
      }, authenticatedUser.token);
      await page.reload();
      await expect(page.getByTestId("task-app")).toBeVisible();
    });

    await use(page);
  }
});

export { expect } from "@playwright/test";
