// Playwright configuration (NIS-071; expanded in NIS-080).
// Serves the repo root statically so the NFR-1 spec runs against the same
// files that ship to GitHub Pages. Uses python3 (present on CI/dev machines)
// so no npm dependency is needed before NIS-080 wires @playwright/test.
const path = require("node:path");

const PORT = Number(process.env.PLAYWRIGHT_PORT || 8907);

/** @type {import('@playwright/test').PlaywrightTestConfig} */
const config = {
  testDir: path.join(__dirname),
  timeout: 60 * 1000,
  expect: { timeout: 10000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    trace: "off",
  },
  webServer: {
    command: `python3 -m http.server ${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: true,
    cwd: path.resolve(__dirname, ".."),
    timeout: 30 * 1000,
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
};

module.exports = config;
