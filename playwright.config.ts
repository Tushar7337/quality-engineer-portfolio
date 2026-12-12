import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const testDatabase = resolve(".playwright/tasks.sqlite");

export default defineConfig({
  testDir: "./qa",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    trace: "retain-on-failure"
  },
  projects: [
    {
      name: "api",
      testDir: "./qa/API",
      use: {
        baseURL: "http://127.0.0.1:4000"
      }
    },
    {
      name: "e2e",
      testDir: "./qa/e2e",
      use: {
        ...devices["Desktop Chrome"],
        baseURL: "http://127.0.0.1:5173"
      }
    }
  ],
  webServer: [
    {
      command: "npm run dev:api",
      url: "http://127.0.0.1:4000/api/health",
      env: {
        DATABASE_PATH: testDatabase
      },
      reuseExistingServer: false,
      timeout: 60_000
    },
    {
      command: "npm run dev:frontend",
      url: "http://127.0.0.1:5173",
      reuseExistingServer: false,
      timeout: 60_000
    }
  ]
});
