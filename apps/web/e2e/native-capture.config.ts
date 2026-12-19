import { defineConfig } from "@playwright/test";
const port = Number(process.env.CAPTURE_PORT ?? 3103);
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: ".",
  testMatch: "**/*.e2e.ts",
  workers: 1,
  use: {
    baseURL,
    launchOptions: {
      executablePath: process.env.CHROMIUM || undefined,
      args: process.env.SOFTWARE === "1"
        ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
        : [],
    },
  },
  webServer: {
    cwd: process.cwd(),
    command: "pnpm start",
    env: { PORT: String(port) },
    url: baseURL + "/health",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
