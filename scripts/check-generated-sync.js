#!/usr/bin/env node
// data/generated sync check (NIS-004).
// Verifies that the committed classic-script bundles in data/generated/*.js
// are exactly what `npm run build:data` would generate from data/*.json
// (SPEC section 2.5). CI runs this after `npm run build:data` together with
// `git diff --exit-code data/generated`; both must pass.
//
// Node only, zero dependencies. Exits 0 when in sync, 1 when out of sync
// (with a hint to run `npm run build:data` and commit the result).

"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const REPO_ROOT = path.resolve(__dirname, "..");
const GENERATED_FILES = [
  "data/generated/nis2-assessment.js",
  "data/generated/redhat-solutions.js",
  "data/generated/sample-assessment.js",
  "data/generated/acme-telco.js",
];

function snapshot() {
  const out = new Map();
  for (const rel of GENERATED_FILES) {
    const full = path.join(REPO_ROOT, rel);
    out.set(rel, fs.existsSync(full) ? fs.readFileSync(full, "utf8") : null);
  }
  return out;
}

function main() {
  const before = snapshot();
  try {
    execFileSync(process.execPath, [path.join(REPO_ROOT, "scripts", "build-data.js")], {
      cwd: REPO_ROOT,
      stdio: ["ignore", "ignore", "inherit"],
    });
  } catch (err) {
    console.error(`check-generated-sync: build:data failed: ${err.message}`);
    process.exit(1);
  }
  const after = snapshot();
  const dirty = [];
  for (const rel of GENERATED_FILES) {
    if (before.get(rel) !== after.get(rel)) {
      dirty.push(rel);
    }
  }
  if (dirty.length > 0) {
    console.error("check-generated-sync: FAIL generated files are out of sync:");
    for (const rel of dirty) {
      if (before.get(rel) === null) {
        console.error(`  ${rel}: missing (run npm run build:data and commit it)`);
      } else {
        console.error(`  ${rel}: differs (run npm run build:data and commit the result)`);
      }
    }
    // Restore the rebuilt output so the working tree is left in the
    // freshly-built state; `git diff` in CI will still show the change.
    process.exit(1);
  }
  console.log("check-generated-sync: ok");
}

if (require.main === module) {
  main();
}

module.exports = { GENERATED_FILES };
