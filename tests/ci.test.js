"use strict";

// NIS-004: CI pipeline and npm scripts — lint, test, schema validation and
// the data/generated sync check work locally and in CI on every PR.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function runScript(script, args = []) {
  return spawnSync(process.execPath, [path.join(ROOT, "scripts", script), ...args], {
    cwd: ROOT,
    encoding: "utf8",
  });
}

function runNpm(script) {
  return spawnSync("npm", ["run", script, "--silent"], {
    cwd: ROOT,
    encoding: "utf8",
  });
}

describe("NIS-004 npm scripts (acceptance: lint/test/build:data work locally)", () => {
  it("package.json defines lint, test, build:data, validate and check:sync", () => {
    const pkg = JSON.parse(read("package.json"));
    assert.ok(pkg.scripts, "package.json must define scripts");
    for (const name of ["lint", "test", "build:data", "validate", "check:sync"]) {
      assert.ok(pkg.scripts[name], `package.json must define script: ${name}`);
    }
    assert.match(pkg.scripts["build:data"], /build-data\.js/);
    assert.match(pkg.scripts.lint, /lint\.js/);
    assert.match(pkg.scripts.validate, /schema-validate\.js/);
    assert.match(pkg.scripts["check:sync"], /check-generated-sync\.js/);
    assert.match(pkg.scripts.test, /node --test/);
  });

  it("npm run lint passes", () => {
    const res = runNpm("lint");
    assert.equal(res.status, 0, `npm run lint failed: ${res.stderr || res.stdout}`);
  });

  it("npm run validate passes on the shipped data", () => {
    const res = runNpm("validate");
    assert.equal(res.status, 0, `npm run validate failed: ${res.stderr || res.stdout}`);
  });

  it("npm run build:data passes and is idempotent", () => {
    const before = {
      assessment: read("data/generated/nis2-assessment.js"),
      solutions: read("data/generated/redhat-solutions.js"),
    };
    const res = runNpm("build:data");
    assert.equal(res.status, 0, `npm run build:data failed: ${res.stderr || res.stdout}`);
    assert.equal(read("data/generated/nis2-assessment.js"), before.assessment);
    assert.equal(read("data/generated/redhat-solutions.js"), before.solutions);
  });

  it("npm run check:sync passes when generated files are in sync", () => {
    const res = runNpm("check:sync");
    assert.equal(res.status, 0, `npm run check:sync failed: ${res.stderr || res.stdout}`);
  });
});

describe("NIS-004 schema validation via scripts/schema-validate.js", () => {
  it("validates the shipped assessment bank and solutions catalogue", () => {
    const res = runScript("schema-validate.js", [
      "schemas/assessment.schema.json",
      "data/nis2-assessment.json",
      "schemas/solutions.schema.json",
      "data/redhat-solutions.json",
    ]);
    assert.equal(res.status, 0, `schema-validate failed: ${res.stderr || res.stdout}`);
    assert.match(res.stdout, /ok data\/nis2-assessment\.json/);
    assert.match(res.stdout, /ok data\/redhat-solutions\.json/);
  });

  it("fails on schema-violating input", () => {
    const tmp = path.join(ROOT, "tests", ".tmp-nis004-invalid.json");
    try {
      fs.writeFileSync(tmp, JSON.stringify({ bogus: true }), "utf8");
      const res = runScript("schema-validate.js", ["schemas/assessment.schema.json", "tests/.tmp-nis004-invalid.json"]);
      assert.notEqual(res.status, 0, "schema-validate must fail on invalid input");
    } finally {
      if (fs.existsSync(tmp)) {
        fs.unlinkSync(tmp);
      }
    }
  });
});

describe("NIS-004 generated sync check detects drift", () => {
  it("check-generated-sync fails when a generated file drifts, then passes after rebuild", () => {
    // Run in an isolated temp copy so parallel test files (e.g. scaffold.test.js)
    // never race against a mutated data/generated/nis2-assessment.js.
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nis2-sync-test-"));
    try {
      fs.cpSync(path.join(ROOT, "data"), path.join(tmp, "data"), { recursive: true });
      fs.mkdirSync(path.join(tmp, "scripts"), { recursive: true });
      fs.copyFileSync(path.join(ROOT, "scripts/build-data.js"), path.join(tmp, "scripts/build-data.js"));
      fs.copyFileSync(path.join(ROOT, "scripts/check-generated-sync.js"), path.join(tmp, "scripts/check-generated-sync.js"));

      const target = path.join(tmp, "data/generated/nis2-assessment.js");
      const original = fs.readFileSync(target, "utf8");
      fs.writeFileSync(target, original + "\n// NIS-004 drift probe\n", "utf8");

      const drifted = spawnSync(process.execPath, [path.join(tmp, "scripts/check-generated-sync.js")], {
        cwd: tmp,
        encoding: "utf8",
      });
      assert.notEqual(drifted.status, 0, "check:sync must fail when generated files drift");
      assert.match(drifted.stderr || drifted.stdout, /out of sync/);

      // check-generated-sync leaves the freshly rebuilt output in place, so a second run passes.
      const clean = spawnSync(process.execPath, [path.join(tmp, "scripts/check-generated-sync.js")], {
        cwd: tmp,
        encoding: "utf8",
      });
      assert.equal(clean.status, 0, `check:sync must pass after rebuild: ${clean.stderr || clean.stdout}`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("NIS-004 CI workflow (acceptance: runs on every PR, failures block merge)", () => {
  it("workflow file exists", () => {
    assert.ok(
      fs.existsSync(path.join(ROOT, ".github/workflows/ci.yml")),
      "missing .github/workflows/ci.yml"
    );
  });

  it("triggers on pull_request and on push to main", () => {
    const yml = read(".github/workflows/ci.yml");
    assert.ok(yml.includes("pull_request"), "CI must run on pull_request");
    assert.ok(yml.includes("push"), "CI must run on push");
    assert.ok(yml.includes("main"), "CI must target the main branch");
  });

  it("runs lint, validate, build:data, sync check and tests", () => {
    const yml = read(".github/workflows/ci.yml");
    for (const step of ["npm run lint", "npm run validate", "npm run build:data", "npm run check:sync", "npm test"]) {
      assert.ok(yml.includes(step), `CI must run: ${step}`);
    }
    assert.ok(yml.includes("git diff --exit-code"), "CI must fail on generated drift via git diff");
    assert.ok(yml.includes("schema-validate") || yml.includes("npm run validate"), "CI must run schema validation");
  });

  it("checks out code with pinned, dependency-free Node setup", () => {
    const yml = read(".github/workflows/ci.yml");
    assert.ok(yml.includes("actions/checkout@"), "CI must check out the repo");
    assert.ok(yml.includes("actions/setup-node@"), "CI must set up Node");
    assert.ok(/node-version:\s*["']?20/.test(yml), "CI must pin a Node 20+ runtime");
  });

  it("fails the run when a step fails (blocks merge via required checks)", () => {
    const yml = read(".github/workflows/ci.yml");
    // No `continue-on-error: true` may silence failures.
    assert.doesNotMatch(yml, /continue-on-error:\s*true/);
  });
});
