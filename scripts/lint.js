#!/usr/bin/env node
// Runtime-hygiene lint (NIS-002, extended in NIS-004).
// Schema validation lives in scripts/schema-validate.js (`npm run validate`)
// and the generated-files sync check in scripts/check-generated-sync.js
// (`npm run check:sync`). CI (.github/workflows/ci.yml) runs
// lint + validate + build:data + sync check + tests.
// Neutrality lint (NIS-011) is implemented below: the vendor-neutral
// assessment bank must not contain the configurable vendor/product terms in
// config/neutrality-terms.json.
// Branding/assets lint (NIS-001b) is implemented below.
//
// This script guards the SPEC 2.5 basics:
// - no fetch() for data in index.html / js/
// - no ES modules (<script type="module">, import/export syntax)
// - no runtime CDN references (remote src/href in index.html)
// - no Red Hat logos or brand assets anywhere in the repo (SPEC 1.3b, NIS-001b)

"use strict";

const fs = require("fs");
const path = require("path");

const REPO_ROOT = path.resolve(__dirname, "..");

function readFiles() {
  const files = [];
  files.push(path.join(REPO_ROOT, "index.html"));
  for (const dir of ["js", "css"]) {
    const full = path.join(REPO_ROOT, dir);
    if (!fs.existsSync(full)) {
      continue;
    }
    for (const entry of fs.readdirSync(full)) {
      if (entry.endsWith(".js") || entry.endsWith(".css")) {
        files.push(path.join(full, entry));
      }
    }
  }
  return files.filter((f) => fs.existsSync(f));
}

function lintContent(rel, content) {
  const errors = [];
  if (content.includes('type="module"') || content.includes("type='module'")) {
    errors.push(`${rel}: ES modules are forbidden (SPEC 2.5); use classic <script> tags`);
  }
  if (/[^a-zA-Z]fetch\s*\(/.test(content)) {
    errors.push(`${rel}: fetch() is forbidden for data (SPEC 2.5); load data via generated <script> files`);
  }
  // Remote scripts/stylesheets. Plain https:// mentions in comments are OK;
  // only actual remote references are flagged.
  if (/(src|href)\s*=\s*["']https?:\/\//.test(content)) {
    errors.push(`${rel}: remote src/href URL found; runtime must not use CDNs (NFR-1)`);
  }
  if (/@import\s+["']https?:\/\//.test(content)) {
    errors.push(`${rel}: remote @import found; runtime must not use CDNs (NFR-1)`);
  }
  if (/cdn\.jsdelivr\.net|unpkg\.com|fonts\.googleapis\.com/.test(content)) {
    errors.push(`${rel}: CDN host found; vendor dependencies instead (NFR-1)`);
  }
  // ES module syntax in runtime js (allow CommonJS guard `module.exports`).
  if (rel.endsWith(".js")) {
    const withoutGuard = content
      .split("\n")
      .filter((line) => !line.includes("module.exports"))
      .join("\n");
    if (/^\s*import\s+[^=]/m.test(withoutGuard) || /^\s*export\s+(default|const|let|var|function|class|\{)/m.test(withoutGuard)) {
      errors.push(`${rel}: ES import/export syntax is forbidden (SPEC 2.5); use window.NIS2 namespace`);
    }
  }
  return errors;
}

// NIS-001b: no Red Hat logos or brand assets (SPEC 1.3b). Product names in
// text (nominative use) are allowed; only image/font brand-asset files with
// Red Hat branding names are rejected. Text mentions of "Red Hat" in .md,
// .json or .js are never flagged here.
const BRAND_ASSET_EXTENSIONS = new Set([
  ".svg",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".ico",
  ".webp",
  ".bmp",
  ".avif",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf",
  ".eot",
]);

// Basename patterns for Red Hat brand assets: official logo/file names,
// the Red Hat Display/Text webfonts, and the Red Hat / PatternFly design
// systems. Plain product-name mentions in code or docs do not match because
// an asset extension is also required (see isBrandAssetPath).
const BRAND_BASENAME_PATTERNS = [
  /red[ -_]?hat/i,
  /\brhds\b/i,
  /patternfly/i,
  /redhatdisplay/i,
  /redhattext/i,
  /red-hat-display/i,
  /red-hat-text/i,
];

function isBrandAssetPath(filePath) {
  const base = path.basename(String(filePath));
  const ext = path.extname(base).toLowerCase();
  if (!BRAND_ASSET_EXTENSIONS.has(ext)) {
    return false;
  }
  return BRAND_BASENAME_PATTERNS.some((re) => re.test(base));
}

function lintBrandAssets(rootDir) {
  const root = rootDir || REPO_ROOT;
  const errors = [];
  const skipDirs = new Set([".git", "node_modules", ".opencode"]);
  const stack = [root];
  while (stack.length > 0) {
    const dir = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (skipDirs.has(entry.name)) {
          continue;
        }
        stack.push(full);
      } else if (entry.isFile() && isBrandAssetPath(full)) {
        const rel = path.relative(root, full);
        errors.push(
          `${rel}: Red Hat logo/brand asset found; repo must not contain Red Hat logos or brand assets (SPEC 1.3b)`
        );
      }
    }
  }
  return errors;
}

// NIS-011: neutrality lint. The vendor-neutral assessment bank
// (data/nis2-assessment.json) must not contain vendor or product terms.
// The term list is configurable in config/neutrality-terms.json so SAs can
// extend it without code changes. Scope is the assessment bank only:
// nominative product-name use in Tab 3, reports and the independence notice
// (SPEC 1.3b) is allowed and never flagged here.
const NEUTRALITY_TERMS_FILE = path.join(REPO_ROOT, "config", "neutrality-terms.json");
const NEUTRALITY_BANK_FILE = path.join(REPO_ROOT, "data", "nis2-assessment.json");

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function loadNeutralityTerms(termsFile) {
  const file = termsFile || NEUTRALITY_TERMS_FILE;
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const terms = Array.isArray(data) ? data : data.terms;
  if (!Array.isArray(terms) || terms.length === 0 || !terms.every((t) => typeof t === "string" && t.trim().length > 0)) {
    throw new Error(`neutrality terms file must hold a non-empty string array: ${file}`);
  }
  const seen = new Set();
  const unique = [];
  for (const term of terms) {
    const key = term.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(term);
    }
  }
  return unique;
}

// Collect every user-visible string in the bank with its location, so a
// violation points at the exact domain/question/field to fix.
function collectBankStrings(bank) {
  const out = [];
  if (typeof bank.framework === "string") {
    out.push({ location: "framework", text: bank.framework });
  }
  for (const level of bank.maturityLevels || []) {
    if (typeof level.label === "string") {
      out.push({ location: `maturityLevels[${level.level}].label`, text: level.label });
    }
    if (typeof level.summary === "string") {
      out.push({ location: `maturityLevels[${level.level}].summary`, text: level.summary });
    }
  }
  for (const domain of bank.domains || []) {
    if (typeof domain.title === "string") {
      out.push({ location: `domain "${domain.id}".title`, text: domain.title });
    }
    for (const question of domain.questions || []) {
      const qid = question.id || "(missing id)";
      if (typeof question.prompt === "string") {
        out.push({ location: `question "${qid}".prompt`, text: question.prompt });
      }
      for (const [level, text] of Object.entries(question.rubric || {})) {
        if (typeof text === "string") {
          out.push({ location: `question "${qid}".rubric[${level}]`, text });
        }
      }
      for (let i = 0; i < (question.auditEvidence || []).length; i++) {
        if (typeof question.auditEvidence[i] === "string") {
          out.push({ location: `question "${qid}".auditEvidence[${i}]`, text: question.auditEvidence[i] });
        }
      }
    }
  }
  return out;
}

function snippetAround(text, index, length, radius) {
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + length + radius);
  return (start > 0 ? "..." : "") + text.slice(start, end).replace(/\s+/g, " ") + (end < text.length ? "..." : "");
}

// Returns [{ term, location, snippet }]; empty means the bank is neutral.
// Matching is case-insensitive on word boundaries, so "medal" does not trip
// the "EDA" term but "Red Hat" and "red hat" both trip "Red Hat".
function findNeutralityViolations(bank, terms) {
  const violations = [];
  const patterns = terms.map((term) => ({
    term,
    re: new RegExp(`\\b${escapeRegExp(term)}\\b`, "gi"),
  }));
  for (const { location, text } of collectBankStrings(bank)) {
    for (const { term, re } of patterns) {
      re.lastIndex = 0;
      const match = re.exec(text);
      if (match) {
        violations.push({
          term,
          location,
          snippet: snippetAround(text, match.index, match[0].length, 40),
        });
      }
    }
  }
  return violations;
}

function lintNeutrality(options) {
  const opts = options || {};
  const bankFile = opts.bankPath || NEUTRALITY_BANK_FILE;
  const termsFile = opts.termsPath || NEUTRALITY_TERMS_FILE;
  const rel = (f) => path.relative(REPO_ROOT, f);
  let terms;
  try {
    terms = loadNeutralityTerms(termsFile);
  } catch (err) {
    return [`${rel(termsFile)}: cannot load neutrality terms: ${err.message}`];
  }
  let bank;
  try {
    bank = JSON.parse(fs.readFileSync(bankFile, "utf8"));
  } catch (err) {
    return [`${rel(bankFile)}: cannot read assessment bank: ${err.message}`];
  }
  return findNeutralityViolations(bank, terms).map(
    (v) => `${rel(bankFile)}: ${v.location} contains banned vendor/product term "${v.term}": "${v.snippet}"`
  );
}

function main() {
  const errors = [];
  for (const file of readFiles()) {
    const rel = path.relative(REPO_ROOT, file);
    const content = fs.readFileSync(file, "utf8");
    errors.push(...lintContent(rel, content));
  }
  errors.push(...lintBrandAssets(REPO_ROOT));
  errors.push(...lintNeutrality());
  if (errors.length > 0) {
    for (const err of errors) {
      console.error(`lint: ${err}`);
    }
    process.exit(1);
  }
  console.log("lint: ok");
}

if (require.main === module) {
  main();
}

module.exports = {
  lintContent,
  lintBrandAssets,
  isBrandAssetPath,
  loadNeutralityTerms,
  collectBankStrings,
  findNeutralityViolations,
  lintNeutrality,
};
