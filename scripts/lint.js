#!/usr/bin/env node
// Runtime-hygiene lint (NIS-002, extended in NIS-004).
// Schema validation lives in scripts/schema-validate.js (`npm run validate`)
// and the generated-files sync check in scripts/check-generated-sync.js
// (`npm run check:sync`). CI (.github/workflows/ci.yml) runs
// lint + validate + build:data + sync check + tests; later tasks add:
// - neutrality lint (NIS-011), branding/assets lint (NIS-001b),
// - no-external-requests E2E (NIS-071).
//
// This script guards the SPEC 2.5 basics:
// - no fetch() for data in index.html / js/
// - no ES modules (<script type="module">, import/export syntax)
// - no runtime CDN references (remote src/href in index.html)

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

function main() {
  const errors = [];
  for (const file of readFiles()) {
    const rel = path.relative(REPO_ROOT, file);
    const content = fs.readFileSync(file, "utf8");
    errors.push(...lintContent(rel, content));
  }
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

module.exports = { lintContent };
