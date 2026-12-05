"use strict";

// NIS-006: Parse the ENISA PDF (CC BY 4.0) into structured intermediate JSON.
// Tests the parser (content-src/parse-enisa.js), the committed intermediate
// JSON counts/structure, and PROVENANCE.md. No network, no PDF required:
// small inline fixtures exercise the parser; the committed JSON is validated
// for counts matching the PDF ("about 52 sections, 154 requirements, 198
// evidence blocks").

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const PARSER = path.join(ROOT, "content-src", "parse-enisa.js");
const INTERMEDIATE = path.join(ROOT, "content-src", "enisa-intermediate.json");
const PROVENANCE = path.join(ROOT, "content-src", "PROVENANCE.md");

function loadIntermediate() {
  return JSON.parse(fs.readFileSync(INTERMEDIATE, "utf8"));
}

// Minimal pdftotext-style fixture exercising chapters, sections,
// three-level + two-level requirements, guidance, evidence, TIPS and footnotes.
const FIXTURE = [
  "Chapter I",
  "",
  "1. POLICY ON THE SECURITY OF",
  "NETWORK AND INFORMATION",
  "SYSTEMS",
  "",
  "1.1 POLICY ON THE SECURITY OF NETWORK AND INFORMATION SYSTEMS",
  "1.1.1. For the purpose of Article 21(2), the policy shall set objectives.",
  "It shall be approved by the management bodies.",
  "GUIDANCE",
  "     \u2022   Set a policy covering all systems in scope.",
  "           continued guidance line for the same bullet.",
  "EXAMPLES OF EVIDENCE",
  "     \u2022   Documented policy containing the required elements.",
  "",
  "                                                         TIPS",
  "GUIDANCE",
  "     \u2022   Tip guidance attached to 1.1.1.",
  "EXAMPLES OF EVIDENCE",
  "     \u2022   Tip evidence attached to 1.1.1.",
  "",
  "(9) The occurrence of events does not automatically require a policy update.",
  "     continuation of footnote 9 that must not leak into guidance.",
  "",
  "Chapter 7",
  "",
  "7. POLICIES AND PROCEDURES TO",
  "ASSESS THE EFFECTIVENESS OF",
  "CYBERSECURITY RISK-",
  "MANAGEMENT MEASURES",
  "",
  "7.1. For the purpose of Article 21(2), point (f), the entities shall establish a policy.",
  "GUIDANCE",
  "     \u2022   Take into account recognised standards (point 2.1).",
  "EXAMPLES OF EVIDENCE",
  "     \u2022   Documented effectiveness policy. See https://example.invalid/docs .",
  "",
  "ANNEX I NATIONAL FRAMEWORKS",
  "annex content must be ignored",
  "7.9. This requirement after ANNEX must be ignored.",
].join("\n");

describe("NIS-006 parser script exists and is dependency-free", () => {
  it("content-src/parse-enisa.js exists and exports parseText", () => {
    assert.ok(fs.existsSync(PARSER), "missing content-src/parse-enisa.js");
    const mod = require(PARSER);
    assert.equal(typeof mod.parseText, "function");
    assert.equal(typeof mod.buildIntermediate, "function");
  });

  it("parser source has zero dependencies (no require beyond node builtins)", () => {
    const src = fs.readFileSync(PARSER, "utf8");
    const requires = Array.from(src.matchAll(/require\(([^)]+)\)/g)).map((m) => m[1]);
    for (const r of requires) {
      assert.match(r, /["'](fs|path|child_process|os)["']/, `unexpected dependency: ${r}`);
    }
    assert.doesNotMatch(src, /ciso-assistant/i, "parser must not reference CISO Assistant content");
  });

  it("CLI reports usage and exits 2 when no input file exists", () => {
    const res = spawnSync(process.execPath, [PARSER, "/nonexistent-enisa-006.txt"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    assert.equal(res.status, 2);
    assert.match(res.stderr || res.stdout, /cannot read input|no input found/i);
  });
});

describe("NIS-006 parseText on a controlled fixture", () => {
  it("extracts chapters, sections, requirements, guidance, evidence, tips and refs", () => {
    const { parseText } = require(PARSER);
    const parsed = parseText(FIXTURE);
    assert.equal(parsed.counts.chapters, 2);
    assert.deepEqual(
      parsed.chapters.map((c) => c.number).sort((a, b) => a - b),
      [1, 7]
    );
    // Sections: 1.1 + 7.1 (two-level requirement group).
    const sectionIds = new Set(parsed.sections.map((s) => s.id));
    assert.ok(sectionIds.has("1.1"), "missing section 1.1");
    assert.ok(sectionIds.has("7.1"), "missing section group 7.1");
    // Requirements: 1.1.1 (three-level) + 7.1 (two-level); ANNEX content ignored.
    const ids = parsed.requirements.map((r) => r.id).sort();
    assert.deepEqual(ids, ["1.1.1", "7.1"]);
    assert.ok(!ids.includes("7.9"), "content after ANNEX I must be ignored");

    const r111 = parsed.requirements.find((r) => r.id === "1.1.1");
    assert.match(r111.text, /management bodies/);
    // Main guidance bullet + wrapped continuation merged into one item.
    assert.equal(r111.guidance.length, 2); // 1 main + 1 tips
    assert.match(r111.guidance[0], /covering all systems/);
    assert.match(r111.guidance[0], /continued guidance line/);
    // Footnote body must not leak into guidance/evidence/text.
    assert.doesNotMatch(r111.guidance.join(" "), /occurrence of events/);
    assert.doesNotMatch(r111.text, /occurrence of events/);
    assert.equal(r111.evidence.length, 2); // 1 main + 1 tips
    assert.match(r111.evidence[0], /Documented policy/);

    const r71 = parsed.requirements.find((r) => r.id === "7.1");
    assert.match(r71.text, /establish a policy/);
    // Annex point reference extracted as refId; URL extracted as refId.
    assert.ok(r71.refIds.some((x) => /point 2\.1/i.test(x)), `missing point ref: ${r71.refIds}`);
    assert.ok(
      r71.evidence.some((e) => /example\.invalid/.test(e)),
      "evidence URL text must be kept"
    );
    assert.ok(
      r71.refIds.some((x) => x.includes("https://example.invalid/docs")),
      `missing URL refId: ${r71.refIds}`
    );
  });

  it("never copies CISO Assistant YAML text into output", () => {
    const { parseText, buildIntermediate } = require(PARSER);
    const parsed = parseText(FIXTURE);
    const out = JSON.stringify(buildIntermediate(parsed, "fixture.txt"));
    assert.doesNotMatch(out, /ciso-assistant/i);
    assert.doesNotMatch(out, /AGPL/i);
  });
});

describe("NIS-006 committed intermediate JSON matches the PDF", () => {
  it("content-src/enisa-intermediate.json exists and parses", () => {
    assert.ok(fs.existsSync(INTERMEDIATE), "missing content-src/enisa-intermediate.json");
    const j = loadIntermediate();
    assert.ok(j.meta && j.counts && j.chapters && j.sections && j.requirements);
  });

  it("counts match the PDF (about 52 sections, 154 requirements, 198 evidence)", () => {
    const j = loadIntermediate();
    const c = j.counts;
    assert.equal(c.chapters, 13, `expected 13 chapters, got ${c.chapters}`);
    assert.ok(
      c.sections >= 45 && c.sections <= 55,
      `sections ${c.sections} not in 45..55 (about 52)`
    );
    assert.ok(
      c.requirements >= 150 && c.requirements <= 165,
      `requirements ${c.requirements} not in 150..165 (about 154)`
    );
    assert.ok(
      c.numbered3Level >= 148 && c.numbered3Level <= 158,
      `3-level ${c.numbered3Level} not in 148..158`
    );
    assert.ok(
      c.guidanceBlocks >= 190 && c.guidanceBlocks <= 205,
      `guidance ${c.guidanceBlocks} not in 190..205`
    );
    assert.ok(
      c.evidenceBlocks >= 195 && c.evidenceBlocks <= 200,
      `evidence ${c.evidenceBlocks} not in 195..200 (expected 198)`
    );
    // The committed run's exact values (pdftotext -layout) document the baseline:
    // 198 evidence blocks; 198-199 guidance blocks (6.8.2 uses "GUIDANCE 67, 68").
    assert.equal(c.evidenceBlocks, 198, "evidence blocks must be 198");
    assert.ok(
      c.guidanceBlocks === 198 || c.guidanceBlocks === 199,
      `guidance blocks must be 198 or 199, got ${c.guidanceBlocks}`
    );
  });

  it("every requirement has id, section, chapter, text, guidance, evidence and refIds", () => {
    const j = loadIntermediate();
    const sectionIds = new Set(j.sections.map((s) => s.id));
    assert.ok(sectionIds.has("1.1") && sectionIds.has("5.1") && sectionIds.has("13.3"));
    assert.ok(sectionIds.has("7.1") && sectionIds.has("9.1"), "must include 7.x/9.x groups");
    for (const r of j.requirements) {
      assert.ok(/^\d{1,2}\.\d{1,2}(\.\d{1,2})?$/.test(r.id), `bad requirement id: ${r.id}`);
      assert.ok(sectionIds.has(r.sectionId), `orphan sectionId ${r.sectionId} for ${r.id}`);
      assert.ok(r.chapter >= 1 && r.chapter <= 13, `bad chapter for ${r.id}`);
      assert.ok(r.text && r.text.length > 20, `empty text for ${r.id}`);
      assert.ok(Array.isArray(r.guidance), `no guidance array for ${r.id}`);
      assert.ok(Array.isArray(r.evidence), `no evidence array for ${r.id}`);
      assert.ok(Array.isArray(r.refIds), `no refIds for ${r.id}`);
    }
    // A few header-style requirements carry no direct block in the PDF
    // (6.9.1 precedes 6.9.2; 11.2.1 precedes 11.2.2). Require >=155 with blocks.
    assert.ok(
      j.requirements.filter((r) => r.guidance.length > 0).length >= 155,
      "too few requirements with guidance"
    );
    assert.ok(
      j.requirements.filter((r) => r.evidence.length > 0).length >= 155,
      "too few requirements with evidence"
    );
    // Spot-check known requirements, including unnumbered 5.2/12.5 paragraphs.
    const ids = new Set(j.requirements.map((r) => r.id));
    for (const expected of ["1.1.1", "5.1.1", "6.5.2", "7.1", "9.1", "5.2", "12.5", "13.3.1"]) {
      assert.ok(ids.has(expected), `missing requirement ${expected}`);
    }
  });

  it("chapters 1-13 all present with sections linked", () => {
    const j = loadIntermediate();
    assert.deepEqual(
      j.chapters.map((c) => c.number),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]
    );
    for (const ch of j.chapters) {
      assert.ok(ch.title && ch.title.length > 3, `empty title for chapter ${ch.number}`);
      assert.ok(ch.sections.length > 0, `chapter ${ch.number} has no sections`);
    }
  });

  it("contains no CISO Assistant / AGPL text", () => {
    const raw = fs.readFileSync(INTERMEDIATE, "utf8");
    assert.doesNotMatch(raw, /ciso-assistant/i);
    assert.doesNotMatch(raw, /intuitem/i);
    // AGPL may appear in PROVENANCE discussion, but never in the JSON payload.
    assert.doesNotMatch(raw, /AGPL/i);
  });

  it("meta carries CC BY 4.0 attribution and change notice", () => {
    const j = loadIntermediate();
    assert.match(j.meta.licence, /CC BY 4\.0/);
    assert.match(j.meta.licenceUrl, /creativecommons\.org\/licenses\/by\/4\.0/);
    assert.match(j.meta.copyrightHolder, /ENISA/);
    assert.match(j.meta.sourceVersion, /1\.0/);
    assert.match(j.meta.sourceDate, /June 2025/);
    assert.match(j.meta.attribution, /ENISA/);
    assert.match(j.meta.attribution, /CC BY 4\.0/);
    assert.match(j.meta.attribution, /does not endorse/i);
    assert.match(JSON.stringify(j.meta), /shortened and reformatted|changes/i);
  });
});

describe("NIS-006 PROVENANCE.md records source, version and licence", () => {
  it("exists and records source, version, licence and cross-check policy", () => {
    assert.ok(fs.existsSync(PROVENANCE), "missing content-src/PROVENANCE.md");
    const md = fs.readFileSync(PROVENANCE, "utf8");
    assert.match(md, /ENISA.*Technical Implementation Guidance/s);
    assert.match(md, /1\.0/);
    assert.match(md, /June 2025/);
    assert.match(md, /2024\/2690/);
    assert.match(md, /CC BY 4\.0/);
    assert.match(md, /creativecommons\.org\/licenses\/by\/4\.0/);
    assert.match(md, /parse-enisa\.js/);
    assert.match(md, /enisa-intermediate\.json/);
    // Licence-change/endorsement wording required by CC BY 4.0.
    assert.match(md, /shortened and reformatted|changes are indicated|changes/i);
    assert.match(md, /does not endorse/i);
    // CISO Assistant: cross-check only, never copied (SPEC 7b).
    assert.match(md, /CISO Assistant/i);
    assert.match(md, /never copied|not copied|never be copied/i);
    assert.match(md, /AGPL/i);
    assert.match(md, /cross-check/i);
  });
});
