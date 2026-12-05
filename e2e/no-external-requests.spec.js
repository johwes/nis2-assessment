// NIS-071 (NFR-1): no external requests at runtime.
// Playwright half of the privacy gate. Asserts that loading the app and
// switching through all three tabs issues zero cross-origin (non same-origin)
// network requests. Allowed: same-origin http(s) to the test server, file://,
// data:, blob:.
// Run: npm run test:e2e (requires `npm i -D @playwright/test` + browsers;
// full E2E wiring lands in NIS-080). Static half: tests/csp.test.js.
//
// Covers SPEC 2.5 hosts: (1) file:// direct open, (2) static http server.

const { test, expect } = require("@playwright/test");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const INDEX_FILE_URL = `file://${path.join(REPO_ROOT, "index.html")}`;

function isAllowed(url, pageUrl) {
  if (url.startsWith("data:") || url.startsWith("blob:")) {
    return true;
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return true;
  }
  if (parsed.protocol === "file:" || parsed.protocol === "data:" || parsed.protocol === "blob:") {
    return true;
  }
  try {
    const page = new URL(pageUrl);
    // Same-origin requests to the test server (or file://) are allowed.
    if (page.protocol === "file:" && parsed.protocol === "file:") {
      return true;
    }
    if (parsed.origin === page.origin) {
      return true;
    }
  } catch {
    // Unparseable page URL: fall through to external.
  }
  return false;
}

async function collectExternal(page) {
  const external = [];
  page.on("request", (request) => {
    const url = request.url();
    if (!isAllowed(url, page.url())) {
      external.push(`${request.method()} ${url}`);
    }
  });
  page.on("requestfailed", (request) => {
    const url = request.url();
    if (!isAllowed(url, page.url())) {
      external.push(`FAILED ${url} :: ${request.failure()?.errorText || "unknown"}`);
    }
  });
  return external;
}

async function exerciseTabs(page) {
  await page.waitForLoadState("domcontentloaded");
  // Let the classic scripts boot and Chart.js render.
  await page.waitForTimeout(1500);
  for (const tabId of ["#tab-assessment", "#tab-overview", "#tab-redhat"]) {
    const tab = page.locator(tabId);
    if ((await tab.count()) > 0) {
      await tab.click();
      await page.waitForTimeout(400);
    }
  }
  await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
}

test.describe("NIS-071 no external requests (NFR-1)", () => {
  test("static server run issues zero cross-origin requests", async ({ page, baseURL }) => {
    const external = await collectExternal(page);
    await page.goto(baseURL || "/", { waitUntil: "domcontentloaded" });
    await exerciseTabs(page);
    expect(external).toEqual([]);
  });

  test("file:// local run issues zero cross-origin requests", async ({ page }) => {
    const external = await collectExternal(page);
    await page.goto(INDEX_FILE_URL, { waitUntil: "domcontentloaded" });
    await exerciseTabs(page);
    expect(external).toEqual([]);
  });

  test("strict CSP meta is present at runtime", async ({ page, baseURL }) => {
    await page.goto(baseURL || "/", { waitUntil: "domcontentloaded" });
    const csp = await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', "content");
    expect(csp).toBeTruthy();
    for (const directive of [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "object-src 'none'",
    ]) {
      expect(csp).toContain(directive);
    }
    expect(csp).not.toContain("unsafe-inline");
    expect(csp).not.toContain("unsafe-eval");
  });
});
