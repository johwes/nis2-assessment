"use strict";

// NIS-011: neutrality lint test — CI fails if the vendor-neutral assessment
// bank contains a configurable list of vendor and product terms.
// Uses node --test only.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  loadNeutralityTerms,
  findNeutralityViolations,
  lintNeutrality,
} = require("../scripts/lint");
const { BANNED_TERMS } = require("../content-src/author-assessment");

const ROOT = path.resolve(__dirname, "..");
const TERMS_FILE = path.join(ROOT, "config", "neutrality-terms.json");
const BANK_FILE = path.join(ROOT, "data", "nis2-assessment.json");

function loadJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
}

function withTempFiles(files, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nis011-"));
  try {
    const paths = {};
    for (const [name, content] of Object.entries(files)) {
      const full = path.join(dir, name);
      fs.writeFileSync(full, content, "utf8");
      paths[name] = full;
    }
    return fn(paths);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

describe("NIS-011 neutrality terms list (configurable)", () => {
  it("config/neutrality-terms.json holds a non-empty unique string list", () => {
    assert.ok(fs.existsSync(TERMS_FILE), "missing config/neutrality-terms.json");
    const terms = loadNeutralityTerms();
    assert.ok(terms.length >= 20, `expected a useful list, got ${terms.length} terms`);
    for (const term of terms) {
      assert.ok(typeof term === "string" && term.trim().length > 0, `bad term: ${JSON.stringify(term)}`);
    }
    assert.equal(new Set(terms.map((t) => t.toLowerCase())).size, terms.length, "terms must be unique");
  });

  it("covers the core vendor and Red Hat portfolio terms", () => {
    const terms = loadNeutralityTerms();
    const lower = new Set(terms.map((t) => t.toLowerCase()));
    for (const required of [
      "red hat",
      "openshift",
      "ansible",
      "rhel",
      "quay",
      "keycloak",
      "microsoft",
      "azure",
      "aws",
      "google cloud",
      "ibm",
    ]) {
      assert.ok(lower.has(required), `terms list must include: ${required}`);
    }
  });

  it("generator guard uses the same configurable list (no drift)", () => {
    const terms = loadNeutralityTerms();
    assert.deepEqual(
      [...BANNED_TERMS].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())),
      [...terms].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())),
      "content-src/author-assessment.js must load config/neutrality-terms.json"
    );
  });

  it("a custom terms file changes what is flagged (configurable, not hardcoded)", () => {
    withTempFiles(
      {
        "terms.json": JSON.stringify({ terms: ["AcmeCorp"] }),
        "bank.json": JSON.stringify({
          schemaVersion: "1.2.0",
          framework: "x",
          maturityLevels: [],
          domains: [
            {
              id: "ch1-x",
              chapter: 1,
              title: "t",
              weight: 1,
              questions: [
                {
                  id: "q1",
                  enisaRef: "Annex 1.1",
                  controlCategory: "technical_core",
                  prompt: "We use AcmeCorp widgets everywhere.",
                  rubric: { 0: "a", 1: "b", 2: "c", 3: "d", 4: "e" },
                  auditEvidence: ["evidence"],
                },
              ],
            },
          ],
        }),
      },
      ({ "terms.json": termsPath, "bank.json": bankPath }) => {
        const flagged = lintNeutrality({ bankPath, termsPath });
        assert.equal(flagged.length, 1, `custom term must be flagged: ${JSON.stringify(flagged)}`);
        assert.match(flagged[0], /AcmeCorp/);
        // A vendor term NOT in the custom list is ignored: the list controls
        // the gate, not hardcoded code.
        const clean = lintNeutrality({
          bankPath,
          termsPath: (() => {
            const alt = path.join(path.dirname(termsPath), "other.json");
            fs.writeFileSync(alt, JSON.stringify({ terms: ["OtherVendor"] }), "utf8");
            return alt;
          })(),
        });
        assert.equal(clean.length, 0, `unlisted terms must not be flagged: ${JSON.stringify(clean)}`);
      }
    );
  });
});

describe("NIS-011 neutrality gate on the shipped bank", () => {
  it("the shipped bank passes the lint (no violations)", () => {
    assert.deepEqual(lintNeutrality(), [], "shipped bank must be neutral");
  });

  it("flags an injected vendor term with question, field and term", () => {
    const bank = loadJson("data/nis2-assessment.json");
    const target = bank.domains[0].questions[0];
    target.prompt += " We run OpenShift everywhere.";
    const violations = findNeutralityViolations(bank, loadNeutralityTerms());
    assert.ok(violations.length >= 1, "injected term must be flagged");
    const hit = violations.find((v) => v.term === "OpenShift");
    assert.ok(hit, `must name the term: ${JSON.stringify(violations)}`);
    assert.match(hit.location, new RegExp(target.id), "must name the question");
    assert.match(hit.location, /prompt/, "must name the field");
  });

  it("matches case-insensitively (lowercase evasion still fails)", () => {
    const bank = loadJson("data/nis2-assessment.json");
    bank.domains[0].questions[0].prompt += " we use red hat products.";
    const violations = findNeutralityViolations(bank, loadNeutralityTerms());
    assert.ok(
      violations.some((v) => v.term === "Red Hat"),
      `lowercase evasion must be flagged: ${JSON.stringify(violations)}`
    );
  });

  it("flags rubric and evidence text, not just prompts", () => {
    const bank = loadJson("data/nis2-assessment.json");
    bank.domains[0].questions[0].rubric["4"] += " Awards include SentinelOne certification.";
    bank.domains[0].questions[1].auditEvidence[0] += " (see Palo Alto docs).";
    const violations = findNeutralityViolations(bank, loadNeutralityTerms());
    assert.ok(violations.some((v) => /rubric\[4\]/.test(v.location)), "rubric hits must be located");
    assert.ok(violations.some((v) => /auditEvidence\[0\]/.test(v.location)), "evidence hits must be located");
  });

  it("does not flag ordinary words containing a term as a substring", () => {
    const bank = {
      framework: "x",
      maturityLevels: [],
      domains: [
        {
          id: "ch1-x",
          chapter: 1,
          title: "t",
          weight: 1,
          questions: [
            {
              id: "q1",
              enisaRef: "Annex 1.1",
              controlCategory: "technical_core",
              prompt: "How mature is the medal ceremony for the sedan pedal wizardry program?",
              rubric: { 0: "a", 1: "b", 2: "c", 3: "d", 4: "e" },
              auditEvidence: ["records of the program"],
            },
          ],
        },
      ],
    };
    // "medal"/"sedan"/"pedal" contain the letters "eda"; "wizardry" contains
    // "wiz". Word-boundary matching must not flag any of them.
    assert.deepEqual(findNeutralityViolations(bank, ["EDA", "Wiz"]), []);
  });

  it("fails loudly (not silently green) when files are unreadable", () => {
    const missing = lintNeutrality({ bankPath: path.join(ROOT, "data", "does-not-exist.json") });
    assert.ok(missing.length > 0, "missing bank must produce an error, not a pass");
    const badTerms = lintNeutrality({ termsPath: path.join(ROOT, "config", "does-not-exist.json") });
    assert.ok(badTerms.length > 0, "missing terms file must produce an error, not a pass");
  });
});
