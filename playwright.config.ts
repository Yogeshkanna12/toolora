import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3100);
const provider = Number(process.env.FAKE_PROVIDER_PORT ?? 3199);
const mail = Number(process.env.FAKE_MAIL_PORT ?? 3198);

export default defineConfig({
  testDir: "tests",
  timeout: 60_000,
  fullyParallel: true,
  use: { baseURL: `http://localhost:${port}`, ...devices["Desktop Chrome"] },
  // Tests run against the production build: run `npm run build` first.
  // The AI text tools talk to a stand-in, so tests never use a real key or cost money.
  webServer: [
    { command: "node tests/fake-provider.mjs", port: provider, reuseExistingServer: true },
    { command: `npx next start -p ${port}`, port, reuseExistingServer: true, env: { CLOUDFLARE_ACCOUNT_ID: "test-account", CLOUDFLARE_API_TOKEN: "test-key", CLOUDFLARE_AI_URL: `http://localhost:${provider}`, GMAIL_USER: "sender-for-tests@example.com", GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop", FEEDBACK_RECIPIENT_EMAIL: "owner-for-tests@example.com", FEEDBACK_TEST_SMTP_PORT: String(mail) } },
  ],
});
