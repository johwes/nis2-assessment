// Playwright configuration (NIS-071; verified and fixed in NIS-072).
// Serves the repo root statically so the NFR-1 spec runs against the same
// files that ship to GitHub Pages. Uses python3 (present on CI/dev machines)
// so no npm dependency is needed to serve files. Covers SPEC 2.5 hosts:
// (1) file:// direct open (no server), (2) static http server.
const path = require("node:path");

const PORT = Number(process.env.PLAYWRIGHT_PORT || 8907);

/** @type {import('@playwright/test').PlaywrightTestConfig} */
const config = {
  // NIS-072: run only the e2e directory (repo root would pick up unit
  // fixtures and slow the gate).
  testDir: path.join(__dirname, "e2e"),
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
    // NIS-072: serve the repo root itself so relative paths resolve exactly
    // as they do on GitHub Pages (previously pointed at the parent dir).
    cwd: __dirname,
    timeout: 30 * 1000,
  },
  // NIS-072: SPEC 2.5/NFR-4 require the file:// double-click run to work in
  // Chromium, Firefox and WebKit. The no-external-requests spec opens
  // file:// directly (no server) plus the static server above, and the gate
  // runs it on all three engines.
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "firefox", use: { browserName: "firefox" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
};

module.exports = config;
