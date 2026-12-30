import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

// The tests use ports and a database of their own, so they can run next to the real app.
const frontendPort = 5190;
const backendPort = 8790;
const dbPath = join(mkdtempSync(join(tmpdir(), "support-e2e-")), "e2e.db");

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${frontendPort}`,
    channel: "chrome",
    trace: "off",
  },
  webServer: {
    command: "node scripts/dev.mjs",
    cwd: "..",
    url: `http://localhost:${frontendPort}/api/meta`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      SUPPORT_DB: dbPath,
      FRONTEND_PORT: String(frontendPort),
      BACKEND_PORT: String(backendPort),
      NO_RELOAD: "1",
    },
  },
});
