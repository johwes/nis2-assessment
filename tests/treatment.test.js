"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function loadJson(rel) {
  return JSON.parse(read(rel));
}

function makeMemoryStorage() {
  const store = Object.create(null);
  return {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
    removeItem(k) { delete store[k]; }
  };
}

// Load classic browser scripts in order
require(path.join(ROOT, "js/strings.js"));
require(path.join(ROOT, "js/scoring.js"));
require(path.join(ROOT, "js/profiles.js"));
require(path.join(ROOT, "js/state.js"));
require(path.join(ROOT, "js/treatment.js"));
require(path.join(ROOT, "js/report.js"));

const { validate } = require(path.join(ROOT, "scripts/schema-validate.js"));

const NIS2 = globalThis.NIS2;
const bank = loadJson("data/nis2-assessment.json");
const exportSchema = loadJson("schemas/export.schema.json");

describe("Risk Treatment Summary (ENISA Annex 2.1)", () => {
  it("stays a classic, vendor-neutral script with no fetch or innerHTML", () => {
    const src = read("js/treatment.js");
    assert.ok(!/\bfetch\s*\(/.test(src), "treatment.js must not call fetch");
    assert.ok(!/\.innerHTML\b/.test(src), "treatment.js must not use innerHTML");
    assert.ok(!/^\s*(import|export)\s/m.test(src), "treatment.js must stay a classic script");
    assert.ok(!/red hat|lightwell|openshift|ansible/i.test(src), "treatment.js must remain vendor-neutral");
  });

  it("extracts gaps below target and carries N/A justifications read-only", () => {
    const state = {
      metadata: { organization: "Example Org", entityClassification: "essential", targetBaseline: 3.0 },
      responses: {
        "5-1-supply-chain-policy": { score: 1, notes: "No approved source list" },
        "6-2-secure-development": { score: 2, notes: "Self-asserted SBOMs only" },
        "6-4-change-maintenance": { score: 3, notes: "Meets target" },
        "6-6-patch-management": { score: 1, notes: "Manual patching" },
        "10-1-hr-security": { score: null, na: true, naJustification: "Handled by parent group HR" }
      }
    };
    const res = NIS2.treatment.extractGapsAndNa(bank, state);
    assert.equal(res.target, 3.0);
    assert.deepEqual(res.gaps.map((g) => g.id), [
      "5-1-supply-chain-policy",
      "6-2-secure-development",
      "6-6-patch-management"
    ]);
    assert.equal(res.naItems.length, 1);
    assert.equal(res.naItems[0].id, "10-1-hr-security");
    assert.equal(res.naItems[0].naJustification, "Handled by parent group HR");
  });

  it("validates decisions softly: due date for any decision, risk+approver+date for accept", () => {
    assert.deepEqual(NIS2.treatment.validateEntry({ decision: "" }), []);
    assert.equal(NIS2.treatment.validateEntry({ decision: "mitigate", dueDate: "" }).length, 1);
    assert.deepEqual(NIS2.treatment.validateEntry({ decision: "mitigate", dueDate: "2027-03-31" }), []);
    const acceptEmpty = NIS2.treatment.validateEntry({ decision: "accept" });
    assert.equal(acceptEmpty.length, 4);
    assert.deepEqual(
      NIS2.treatment.validateEntry({
        decision: "accept",
        riskStatement: "TLS + proxy cache only",
        approver: "CISO",
        approvalDate: "2026-12-11",
        dueDate: "2027-06-30"
      }),
      []
    );
  });

  it("auto-suggests next review date +12 months including leap days", () => {
    assert.equal(NIS2.treatment.suggestNextReviewDate("2026-12-11"), "2027-12-11");
    assert.equal(NIS2.treatment.suggestNextReviewDate("2028-02-29"), "2029-02-28");
  });

  it("persists 3 gap decisions across localStorage reload and JSON export/import round-trip", () => {
    const storage = makeMemoryStorage();
    const initialState = {
      metadata: { organization: "Nordic Grid AB", entityClassification: "essential", targetBaseline: 3.0 },
      responses: {
        "5-1-supply-chain-policy": { score: 1, notes: "Public repos" },
        "6-2-secure-development": { score: 2, notes: "No upstream SLSA provenance" },
        "6-6-patch-management": { score: 1, notes: "Rebuild lag" },
        "6-10-vulnerability-disclosure": { score: 2, notes: "Manual CVE triage" },
        "10-1-hr-security": { score: null, na: true, naJustification: "Outsourced to holding company" }
      },
      treatment: {
        header: {
          methodology: "Likelihood x impact against L3.0 target",
          scope: "Nordic Grid AB — Essential entity",
          assessmentDate: "2026-12-11",
          exportVersion: "1.3.0"
        },
        signOff: {
          approverName: "Anna Berg, CISO",
          signature: "Anna Berg",
          approvalDate: "2026-12-11",
          nextReviewDue: "2027-12-11"
        },
        entries: {
          "6-2-secure-development": {
            decision: "accept",
            riskStatement: "No upstream SLSA provenance on Maven deps",
            compensatingControls: "Internal proxy + pinning + build-time SBOM",
            owner: "Head of App Eng",
            dueDate: "2027-06-30",
            approver: "Anna Berg, CISO",
            approvalDate: "2026-12-11"
          },
          "6-6-patch-management": {
            decision: "mitigate",
            riskStatement: "Community Linux rebuild lag",
            compensatingControls: "Perimeter segmentation",
            owner: "Platform Lead",
            dueDate: "2027-03-31",
            approver: "VP Ops",
            approvalDate: "2026-12-11"
          },
          "6-10-vulnerability-disclosure": {
            decision: "deferred",
            riskStatement: "No builder VEX feed yet",
            compensatingControls: "Weekly CVE scan",
            owner: "AppSec Lead",
            dueDate: "2027-09-30",
            approver: "",
            approvalDate: ""
          }
        }
      }
    };

    assert.equal(NIS2.state.save(initialState, storage, bank), true);
    const reloaded = NIS2.state.load(storage, bank);
    assert.ok(reloaded && reloaded.treatment, "treatment should survive localStorage reload");
    assert.equal(reloaded.treatment.entries["6-2-secure-development"].decision, "accept");
    assert.equal(reloaded.treatment.entries["6-6-patch-management"].decision, "mitigate");
    assert.equal(reloaded.treatment.entries["6-10-vulnerability-disclosure"].decision, "deferred");
    assert.equal(reloaded.treatment.signOff.signature, "Anna Berg");

    // Export JSON -> schema-valid -> import round-trip
    const exported = NIS2.state.buildExportDocument(bank, reloaded, { now: "2026-12-11T12:00:00Z" });
    assert.deepEqual(validate(exported, exportSchema), []);
    const imported = NIS2.state.importFromText(JSON.stringify(exported), bank);
    assert.equal(imported.ok, true);
    assert.equal(imported.state.treatment.signOff.nextReviewDue, "2027-12-11");
    assert.equal(imported.state.treatment.entries["6-2-secure-development"].owner, "Head of App Eng");

    // Markdown report appends Risk Treatment Summary with undecided warning, N/A table, and Sign-Off
    const md = NIS2.report.buildReportMarkdown(bank, reloaded.responses, {
      metadata: reloaded.metadata,
      treatment: reloaded.treatment,
      state: reloaded,
      now: "2026-12-11T12:00:00Z"
    });
    assert.match(md, /## Risk Treatment Summary \(ENISA Annex 2\.1\)/);
    assert.match(md, /1 gap\(s\) remain undecided/);
    assert.match(md, /\| .*6\.2.* \| L2 -> L3\.0 \| Accept \|/);
    assert.match(md, /### Excluded Controls \(Not Applicable/);
    assert.match(md, /Outsourced to holding company/);
    assert.match(md, /### Management Sign-Off/);
    assert.match(md, /Anna Berg, CISO/);
  });

  it("ships risk-treatment.html and A4 landscape print rules", () => {
    const html = read("risk-treatment.html");
    assert.match(html, /js\/treatment\.js/);
    assert.match(html, /css\/treatment\.css/);
    assert.match(html, /css\/print\.css/);
    const printCss = read("css/print.css");
    assert.match(printCss, /@page nis2-landscape/);
    assert.match(printCss, /\.nis2-treatment-page/);
  });

  it("builds a vendor-neutral educational 'Explain this requirement' prompt with ENISA context", () => {
    require(path.join(ROOT, "js/assessment-ui.js"));
    const q = bank.domains
      .flatMap((d) => d.questions)
      .find((item) => item.id === "6-6-patch-management");
    const prompt = globalThis.NIS2.assessmentUI.explainRequirementPromptText(q);
    assert.match(prompt, /NIS2 & ENISA compliance educator/);
    assert.match(prompt, /Annex 6\.6/);
    assert.match(prompt, /Guidance context:/);
    assert.match(prompt, /Examples of ENISA audit evidence:/);
    assert.match(prompt, /outcome-based/);
    assert.match(prompt, /Annex 2\.1 risk acceptance/);
    assert.ok(!/red hat|lightwell|openshift|ansible/i.test(prompt), "learning prompt must stay vendor-neutral");
  });
});
