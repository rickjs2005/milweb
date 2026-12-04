import { defineConfig, devices } from "@playwright/test";

/**
 * By default the suite drives the dev server on :3210 (reused when it is already running).
 * HQ_E2E_PROD=1 runs it against a production build served on :3211 (run `npm run build` first).
 *
 * Browsers. The suite runs full Chromium in its new headless mode, which reaches the machine's
 * GPU: the scene then runs at full speed and game time is real time. Playwright's default
 * "headless shell" draws WebGL in software (SwiftShader) at about two frames a second, where
 * the game falls behind the clock; HQ_E2E_SOFTWARE=1 selects it, to see how the project behaves
 * there (the gameplay specs skip themselves). HQ_E2E_HEADED_GPU=1 opens system Chrome with a
 * window instead, to watch a run.
 */
const prod = process.env.HQ_E2E_PROD === "1";
const realGpu = process.env.HQ_E2E_HEADED_GPU === "1";
const software = process.env.HQ_E2E_SOFTWARE === "1";
const port = prod ? 3211 : 3210;

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
    ...(realGpu ? { channel: "chrome", headless: false } : software ? {} : { channel: "chromium" }),
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 810 } },
    },
    {
      name: "phone",
      use: { ...devices["Pixel 7"] },
      grep: /@responsive/,
    },
  ],
  webServer: {
    command: prod ? "npm run start" : "npm run dev",
    url: `http://localhost:${port}`,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
