// The visual regression and browser accessibility suites (ADR-0041 draft; packages/ui/docs/data-grid/TESTING.md):
// Chromium only, against the admin app as it is built, previewed on a port of its own. Run them with
// `pnpm test:visual` from the repository's root, which builds the packages first; never part of `pnpm ci:local`.

import process from "node:process";

import { defineConfig, devices } from "@playwright/test";

/** The ports the dev servers use (`pnpm dev`, rules/project-profile.md), which the preview must leave alone. */
const DEV_PORTS: ReadonlySet<number> = new Set([3000, 3001, 3002, 3003]);

/** The preview's port: `VISUAL_PORT`, or 3510. Refuses a dev server's port and anything that is not a port. */
function previewPort(value: string | undefined): number {
  const port = Number(value ?? "3510");
  if (!Number.isInteger(port) || port < 1024 || port > 65_535)
    throw new Error(`VISUAL_PORT must be a port number, not ${value}.`);
  if (DEV_PORTS.has(port)) throw new Error(`VISUAL_PORT ${port} is a dev server's port. Use one in 3500-3599.`);
  return port;
}

const PORT = previewPort(process.env["VISUAL_PORT"]);
/**
 * The API's port for the preview: the showcase's tables read every page from it (#51), so the reference screens show
 * the rows the API serves. `VISUAL_API_PORT`, or 3590; in the visual range, never a dev server's.
 */
const API_PORT = previewPort(process.env["VISUAL_API_PORT"] ?? "3590");
const CI = process.env["CI"] !== undefined && process.env["CI"] !== "";

export default defineConfig({
  testDir: "./test/visual",
  testMatch: "**/*.visual.ts",
  // Baselines beside the suites, one per platform: fonts render differently on macOS and Linux.
  snapshotPathTemplate: "{testDir}/__screenshots__/{testFilePath}/{arg}-{platform}{ext}",
  outputDir: "./test-results/visual",
  fullyParallel: true,
  forbidOnly: true,
  // A screenshot that needs a second try is unstable: mask the region instead of retrying.
  retries: 0,
  workers: CI ? 2 : undefined,
  reporter: [["list"], ["html", { outputFolder: "./playwright-report", open: "never" }]],
  expect: {
    timeout: 15_000,
    toHaveScreenshot: { animations: "disabled", caret: "hide", scale: "css" },
  },
  use: {
    baseURL: `http://localhost:${PORT}`,
    timezoneId: "Asia/Kuala_Lumpur",
    locale: "en-MY",
    reducedMotion: "reduce",
    deviceScaleFactor: 1,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], deviceScaleFactor: 1 } }],
  // Playwright starts both servers and stops them when the run ends. The API first: the preview renders the showcase's
  // tables from it on the server.
  webServer: [
    {
      command: "pnpm --filter @repo/api run build && pnpm --filter @repo/api run start",
      url: `http://localhost:${API_PORT}/health`,
      env: { PORT: String(API_PORT) },
      reuseExistingServer: false,
      timeout: 300_000,
      stdout: "ignore",
      stderr: "pipe",
    },
    {
      command: `pnpm run build && pnpm exec vp preview --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}/components`,
      env: { API_URL: `http://localhost:${API_PORT}` },
      // Always a fresh build: a server left running could be an older one.
      reuseExistingServer: false,
      timeout: 300_000,
      stdout: "ignore",
      stderr: "pipe",
    },
  ],
});
