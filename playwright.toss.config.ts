import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/toss",
  outputDir: ".local/toss-ui-test-results",
  fullyParallel: true,
  workers: 2,
  timeout: 30000,
  use: {
    baseURL: "http://127.0.0.1:5186",
    serviceWorkers: "block",
    viewport: { width: 375, height: 812 },
  },
  webServer: {
    cwd: "src/toss",
    command:
      "node_modules/.bin/vite build --mode toss-connected --outDir ../../.local/toss-ui-test && node_modules/.bin/vite preview --host 127.0.0.1 --port 5186 --strictPort --outDir ../../.local/toss-ui-test",
    url: "http://127.0.0.1:5186",
    reuseExistingServer: false,
    timeout: 90000,
  },
});
