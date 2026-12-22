import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3100);

export default defineConfig({
  testDir: "tests",
  timeout: 60_000,
  fullyParallel: true,
  use: { baseURL: `http://localhost:${port}`, ...devices["Desktop Chrome"] },
  // Tests run against the production build: run `npm run build` first.
  webServer: { command: `npx next start -p ${port}`, port, reuseExistingServer: true },
});
