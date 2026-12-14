import { defineConfig, devices } from "@playwright/test";

// E2E de UI/UX en navegador real. La API de Django NO se levanta: cada test
// intercepta las llamadas a API_HOST (tests/e2e/mock-api.ts), así que los
// escenarios son deterministas y no tocan ninguna base de datos.
export const API_HOST = "http://api.e2e.test";
const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "tests/e2e/.report" }]],
  outputDir: "tests/e2e/.results",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "es-MX",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "escritorio", use: { ...devices["Desktop Chrome"] } },
    { name: "movil", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `pnpm exec next dev --port ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    timeout: 180_000,
    reuseExistingServer: true,
    env: { NEXT_PUBLIC_HOST: API_HOST, NEXT_PUBLIC_UPLOAD_HOST: API_HOST },
  },
});
