import { defineConfig } from "@playwright/test";

const port = 18916;
const url = "http://127.0.0.1:" + port;
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  use: {
    baseURL: url,
    channel: process.env.BROWSER_CHANNEL,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  webServer: {
    command: "python ../start.py --port " + port + " --temporary",
    port,
    reuseExistingServer: false,
    env: { FLOWLAW_CHAT_URL: "", FLOWLAW_MODEL: "", FLOWLAW_API_KEY: "" },
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1366, height: 900 } } },
    {
      name: "mobile",
      use: {
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
});
