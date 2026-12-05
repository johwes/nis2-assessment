// NIS-080: end-to-end survey flows (SPEC 8, SPEC 9).
// Covers the release-critical paths on a static server (and a file://
// smoke for SPEC 2.5): sample load, export, import, Tab 3 (live + standalone
// upload) and the Gap-to-Solution playbook download.
// Classic app, no network: every test starts from a cleared localStorage so
// runs are independent across the chromium/firefox/webkit projects.
// Run: npm run test:e2e (playwright test).

const { test, expect } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");

const REPO_ROOT = path.resolve(__dirname, "..");
const INDEX_FILE_URL = `file://${path.join(REPO_ROOT, "index.html")}`;

function sampleReportText() {
  return fs.readFileSync(path.join(REPO_ROOT, "data/samples/sample-assessment.json"), "utf8");
}

// Fresh load with no saved progress: clear localStorage, then reload so the
// survey boots empty (sample loads without a confirm dialog in that state).
async function freshGoto(page, baseURL) {
  await page.goto(baseURL || "/", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    try {
      window.localStorage.clear();
    } catch (err) {
      // Storage may be unavailable; the reload below still resets the view.
    }
  });
  await page.goto(baseURL || "/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#nis2-load-sample")).toBeVisible({ timeout: 10000 });
}

async function loadSample(page) {
  await page.click("#nis2-load-sample");
  await expect(page.locator("#nis2-sample-status")).toContainText(/Sample assessment loaded/, {
    timeout: 10000,
  });
}

async function downloadPath(download) {
  const filePath = await download.path();
  if (!filePath) {
    throw new Error("download produced no path");
  }
  return fs.readFileSync(filePath, "utf8");
}

test.describe("NIS-080 sample flow (FR-C1)", () => {
  test("Load Sample populates Tab 1 and the Tab 2 overview", async ({ page, baseURL }) => {
    await freshGoto(page, baseURL);
    await loadSample(page);

    // Tab 1 shows the sample organisation and answered questions.
    await expect(page.locator("#nis2-org")).toHaveValue(/Example Manufacturing AB/);
    const questions = page.locator(".nis2-question");
    await expect.poll(async () => questions.count(), { timeout: 10000 }).toBeGreaterThan(40);

    // Tab 2 renders the radar, score table and ranked gaps live.
    await page.click("#tab-overview");
    await expect(page.locator("#nis2-radar-canvas")).toBeVisible({ timeout: 10000 });
    await expect(page.locator(".nis2-score-table")).toBeVisible();
    const gapItems = page.locator(".nis2-gap-item");
    await expect.poll(async () => gapItems.count(), { timeout: 10000 }).toBeGreaterThan(0);
  });
});

test.describe("NIS-080 export flow (FR-I1, SPEC 3.2)", () => {
  test("Export downloads a valid maturity report JSON", async ({ page, baseURL }) => {
    await freshGoto(page, baseURL);
    await loadSample(page);

    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 15000 }),
      page.click("#nis2-export"),
    ]);
    const suggested = download.suggestedFilename();
    expect(suggested).toMatch(/^nis2-assessment-.*-\d{4}-\d{2}-\d{2}\.json$/);

    const text = await downloadPath(download);
    const doc = JSON.parse(text);
    expect(doc.exportVersion).toMatch(/^\d+\.\d+\.\d+$/);
    expect(doc.assessmentSchemaVersion).toMatch(/^\d+\.\d+\.\d+$/);
    expect(Date.parse(doc.exportedAt)).not.toBeNaN();
    expect(doc.metadata.organization).toBeTruthy();
    expect(doc.metadata.entityClassification).toMatch(/^(essential|important)$/);
    expect(Object.keys(doc.responses).length).toBeGreaterThan(40);
    await expect(page.locator("#nis2-export-status")).toContainText(/Exported nis2-assessment-/);
  });
});

test.describe("NIS-080 import flow (FR-I2, non-destructive)", () => {
  test("Clear then import restores the exported state", async ({ page, baseURL }) => {
    await freshGoto(page, baseURL);
    await loadSample(page);

    // Capture the live export to re-import below.
    const [exportDownload] = await Promise.all([
      page.waitForEvent("download", { timeout: 15000 }),
      page.click("#nis2-export"),
    ]);
    const exportedText = await downloadPath(exportDownload);
    const exported = JSON.parse(exportedText);
    expect(Object.keys(exported.responses).length).toBeGreaterThan(40);

    // Clear (confirm dialog) empties the survey.
    page.once("dialog", (dialog) => dialog.accept());
    await page.click("#nis2-clear");
    await expect(page.locator("#nis2-org")).toHaveValue("", { timeout: 10000 });

    // Import the just-exported file; answers come back.
    await page.setInputFiles("#nis2-import-file", {
      name: exportDownload.suggestedFilename() || "nis2-assessment-report.json",
      mimeType: "application/json",
      buffer: Buffer.from(exportedText, "utf8"),
    });
    await expect(page.locator("#nis2-import-status")).toContainText(/Imported .* answers applied/, {
      timeout: 10000,
    });
    await expect(page.locator("#nis2-org")).toHaveValue(exported.metadata.organization);
  });

  test("Invalid import is rejected and the current answers survive", async ({ page, baseURL }) => {
    await freshGoto(page, baseURL);
    await loadSample(page);
    const orgBefore = await page.locator("#nis2-org").inputValue();

    await page.setInputFiles("#nis2-import-file", {
      name: "broken.json",
      mimeType: "application/json",
      buffer: Buffer.from("not json{{{", "utf8"),
    });
    await expect(page.locator("#nis2-import-status")).toContainText(/Import failed.*left unchanged/, {
      timeout: 10000,
    });
    expect(await page.locator("#nis2-org").inputValue()).toBe(orgBefore);
  });
});

test.describe("NIS-080 Tab 3 live session (FR-R1, R3, R4, R5, R6)", () => {
  test("Ranked stack, per-gap cards, ecosystem/out-of-scope and coverage are shown", async ({
    page,
    baseURL,
  }) => {
    await freshGoto(page, baseURL);
    await loadSample(page);

    await page.click("#tab-redhat");
    await expect(page.locator("#nis2-redhat-source")).toContainText(/current session/, {
      timeout: 10000,
    });

    const stackItems = page.locator(".nis2-redhat-stack-item");
    await expect.poll(async () => stackItems.count(), { timeout: 10000 }).toBeGreaterThan(0);

    const gapItems = page.locator(".nis2-redhat-gap-item");
    await expect.poll(async () => gapItems.count(), { timeout: 10000 }).toBeGreaterThan(0);

    // Coverage summary plus the always-visible responsibility panels.
    await expect(page.locator(".nis2-redhat-coverage-summary")).toContainText(/addressable by Red Hat/);
    await expect(page.locator(".nis2-redhat-ecosystem").first()).toBeVisible();
    await expect(page.locator(".nis2-redhat-outofscope").first()).toBeVisible();
  });
});

test.describe("NIS-080 Tab 3 standalone upload (FR-R1 standalone)", () => {
  test("A fresh page plus an uploaded report yields the same ranked view", async ({
    page,
    baseURL,
  }) => {
    await freshGoto(page, baseURL);

    // No answers yet: Tab 3 guides towards Tab 1 or an upload.
    await page.click("#tab-redhat");
    await expect(page.locator("#redhat-root")).toContainText(/No answers yet|Upload maturity report/, {
      timeout: 10000,
    });

    await page.setInputFiles("#nis2-redhat-file", {
      name: "sample-assessment.json",
      mimeType: "application/json",
      buffer: Buffer.from(sampleReportText(), "utf8"),
    });
    // NOTE: the upload handler re-renders Tab 3 on success (app.js
    // refreshRedhatTab), which recreates the upload status line with its
    // default text. The source line is therefore the stable signal that
    // the standalone upload took effect.
    await expect(page.locator("#nis2-redhat-source")).toContainText(/sample-assessment\.json/, {
      timeout: 10000,
    });
    await expect.poll(async () => page.locator(".nis2-redhat-stack-item").count(), {
      timeout: 10000,
    }).toBeGreaterThan(0);
    await expect.poll(async () => page.locator(".nis2-redhat-gap-item").count(), {
      timeout: 10000,
    }).toBeGreaterThan(0);
  });
});

test.describe("NIS-080 playbook export (FR-R7)", () => {
  test("Playbook download mirrors the Tab 3 analysis", async ({ page, baseURL }) => {
    await freshGoto(page, baseURL);
    await loadSample(page);
    await page.click("#tab-redhat");
    await expect(page.locator(".nis2-redhat-stack-item").first()).toBeVisible({ timeout: 10000 });

    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 15000 }),
      page.click("#nis2-playbook-download"),
    ]);
    expect(download.suggestedFilename()).toMatch(/^nis2-playbook-.*-\d{4}-\d{2}-\d{2}\.md$/);

    const markdown = await downloadPath(download);
    for (const section of [
      "# NIS2 Gap-to-Solution Playbook",
      "## Weak domains",
      "## Ranked reference stack",
      "## Per-gap actions",
      "## Shared-responsibility boundaries",
      "## Ecosystem and partner tooling gaps",
      "## Governance and physical gaps",
      "Customer-confirmation note",
      "ENISA",
      "independent, community tool",
    ]) {
      expect(markdown).toContain(section);
    }
    await expect(page.locator("#nis2-playbook-status")).toContainText(/Playbook ready/);
  });
});

test.describe("NIS-080 file:// local run (SPEC 2.5)", () => {
  test("Double-clicking index.html renders all three tabs offline", async ({ page }) => {
    await page.goto(INDEX_FILE_URL, { waitUntil: "domcontentloaded" });
    await expect(page.locator("#nis2-load-sample")).toBeVisible({ timeout: 10000 });
    for (const tab of ["#tab-assessment", "#tab-overview", "#tab-redhat"]) {
      await page.click(tab);
    }
    await expect(page.locator("#tab-redhat")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#redhat-root")).toContainText(/Upload maturity report|reference stack|No answers yet/);
  });
});
