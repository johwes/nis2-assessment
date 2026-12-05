"use strict";

// NIS-060: Executive report print stylesheet (FR-P1).
// Acceptance: navigation hidden, page breaks sensible, chart prints in
// colour and in greyscale. Covers chart, score table, ranked gaps and the
// evidence checklist. Uses node --test only, no network, no DOM library.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

describe("NIS-060 executive print wiring (SPEC 2.5, FR-P1)", () => {
  it("index.html loads print.css for print media only", () => {
    const html = read("index.html");
    assert.ok(
      html.includes('href="css/print.css"') && html.includes('media="print"'),
      "index.html must load css/print.css with media=\"print\""
    );
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/);
  });

  it("print.css stays dependency-free (no fetch, CDN, ES modules)", () => {
    const css = read("css/print.css");
    assert.doesNotMatch(css, /fetch\s*\(/);
    assert.doesNotMatch(css, /cdn\.jsdelivr\.net|unpkg\.com|fonts\.googleapis\.com/);
    assert.doesNotMatch(css, /(src|href)\s*=\s*["']https?:\/\//);
    assert.doesNotMatch(css, /@import\s+["']https?:\/\//);
  });

  it("defines a page size and print scope", () => {
    const css = read("css/print.css");
    assert.ok(css.includes("@page"), "print.css must define @page for PDF margins/size");
    assert.ok(css.includes("@media print"), "print.css must scope rules to @media print");
  });
});

describe("NIS-060 navigation is hidden on paper (FR-P1)", () => {
  it("hides tab chrome, skip link and buttons", () => {
    const css = read("css/print.css");
    assert.ok(css.includes(".tabs"), "tabs must be hidden on paper");
    assert.ok(css.includes(".skip-link"), "skip link must be hidden on paper");
    assert.ok(css.includes("button"), "buttons must be hidden on paper");
  });

  it("hides interactive Tab 1/Tab 2 controls", () => {
    const css = read("css/print.css");
    assert.ok(css.includes("#state-controls"), "autosave controls must be hidden on paper");
    assert.ok(css.includes("#export-controls"), "export controls must be hidden on paper");
    assert.ok(css.includes("#import-controls"), "import controls must be hidden on paper");
    assert.ok(css.includes("#baseline-controls"), "baseline controls must be hidden on paper");
  });

  it("hides in-report navigation links", () => {
    const css = read("css/print.css");
    assert.ok(
      css.includes(".nis2-gap-link"),
      "\"View in assessment\" links have no paper target and must be hidden"
    );
  });
});

describe("NIS-060 executive sections print (chart, table, gaps, evidence)", () => {
  it("styles the radar chart block for paper", () => {
    const css = read("css/print.css");
    assert.ok(css.includes(".nis2-radar"), "radar block must have print rules");
    assert.ok(
      css.includes(".nis2-radar-canvas-holder"),
      "radar canvas holder must have print rules"
    );
  });

  it("styles the score table and accessible data table for paper", () => {
    const css = read("css/print.css");
    assert.ok(css.includes(".nis2-score-table"), "score table must have print rules");
    assert.ok(css.includes(".nis2-radar-table"), "chart data table must have print rules");
  });

  it("styles the ranked gap list for paper", () => {
    const css = read("css/print.css");
    assert.ok(
      css.includes(".nis2-overview-gaps") || css.includes(".nis2-gap-item"),
      "ranked gaps must have print rules"
    );
  });

  it("keeps the evidence checklist visible on paper", () => {
    const css = read("css/print.css");
    assert.ok(css.includes(".nis2-evidence"), "evidence drawer must have print rules");
    assert.ok(
      css.includes("details.nis2-evidence"),
      "closed evidence disclosures must expand on paper"
    );
    assert.ok(
      css.includes("details.nis2-radar-data"),
      "closed chart data table must expand on paper"
    );
  });

  it("keeps footer attribution visible", () => {
    const css = read("css/print.css");
    assert.ok(css.includes(".site-footer"), "footer (attribution/disclaimer) must print");
  });
});

describe("NIS-060 page breaks are sensible", () => {
  it("avoids orphan headings and split cards/rows", () => {
    const css = read("css/print.css");
    assert.ok(css.includes("break-after: avoid"), "headings must avoid orphans");
    assert.ok(css.includes("break-inside: avoid"), "cards/rows must not split across pages");
    assert.ok(css.includes(".nis2-radar"), "chart block must avoid splitting");
    assert.ok(
      css.includes(".nis2-score-table tr") || css.includes(".nis2-score-table"),
      "score table rows must avoid splitting"
    );
  });

  it("repeats table headers across pages", () => {
    const css = read("css/print.css");
    assert.ok(
      css.includes("table-header-group"),
      "thead must repeat via display: table-header-group"
    );
  });
});

describe("NIS-060 chart prints in colour and in greyscale", () => {
  it("preserves chart colours when the printer has them", () => {
    const css = read("css/print.css");
    assert.ok(
      css.includes("print-color-adjust"),
      "print.css must set print-color-adjust for faithful colour PDF"
    );
    const idx = css.indexOf(".nis2-radar-canvas-holder canvas");
    assert.ok(idx !== -1, "radar canvas must carry the print-color-adjust rule");
    const window = css.slice(idx, idx + 400);
    assert.ok(
      window.includes("print-color-adjust: exact"),
      "radar canvas must print colours exactly"
    );
  });

  it("constrains chart media to the page", () => {
    const css = read("css/print.css");
    assert.ok(css.includes("canvas"), "canvas must be constrained to the page");
    assert.ok(css.includes("max-width"), "media must be constrained to the page width");
  });

  it("relies on dash styles (not colour alone) for series", () => {
    // The greyscale half of the acceptance is structural: Current is solid,
    // Target is dashed and Baseline is dotted, so the series stay distinct
    // without colour. Assert the chart config actually uses dashes.
    const code = read("js/radar.js");
    assert.ok(code.includes("borderDash"), "radar datasets must use dash styles");
  });
});
