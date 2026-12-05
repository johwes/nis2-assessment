"use strict";

// NIS-073: GitHub Pages workflow.
// Acceptance: tests run first, then it deploys on merge to main.
// Relative paths work under /<repo>/.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

describe("NIS-073 Pages workflow exists and deploys on merge to main", () => {
  it("workflow file exists", () => {
    assert.ok(
      exists(".github/workflows/pages.yml"),
      "missing .github/workflows/pages.yml"
    );
  });

  it("triggers on push to main (merge) plus manual dispatch, not on pull_request", () => {
    const yml = read(".github/workflows/pages.yml");
    assert.ok(yml.includes("push"), "Pages workflow must run on push");
    assert.ok(yml.includes("main"), "Pages workflow must target the main branch");
    assert.ok(
      yml.includes("workflow_dispatch"),
      "Pages workflow must allow manual dispatch"
    );
    assert.doesNotMatch(
      yml,
      /pull_request/,
      "Pages deploy must not run on pull_request (deploy on merge to main only)"
    );
  });

  it("requests the Pages deploy permissions", () => {
    const yml = read(".github/workflows/pages.yml");
    assert.ok(yml.includes("pages: write"), "must request pages: write");
    assert.ok(yml.includes("id-token: write"), "must request id-token: write");
    assert.ok(yml.includes("contents: read"), "must request contents: read");
  });

  it("serialises Pages deployments with a concurrency group", () => {
    const yml = read(".github/workflows/pages.yml");
    assert.ok(yml.includes("concurrency:"), "must define a concurrency group");
    assert.ok(yml.includes("group: pages"), "concurrency group must be pages");
    assert.ok(
      /cancel-in-progress:\s*false/.test(yml),
      "must not cancel an in-progress Pages deployment"
    );
  });

  it("uses the official Pages actions (pinned) with the github-pages environment", () => {
    const yml = read(".github/workflows/pages.yml");
    assert.ok(
      yml.includes("actions/configure-pages@v5"),
      "must use actions/configure-pages (pinned)"
    );
    assert.ok(
      yml.includes("actions/upload-pages-artifact@v3"),
      "must use actions/upload-pages-artifact (pinned)"
    );
    assert.ok(
      yml.includes("actions/deploy-pages@v4"),
      "must use actions/deploy-pages (pinned)"
    );
    assert.ok(
      yml.includes("github-pages"),
      "deploy job must target the github-pages environment"
    );
    assert.ok(
      yml.includes("actions/checkout@v4"),
      "must check out the repo (pinned)"
    );
    assert.ok(
      yml.includes("actions/setup-node@v4"),
      "must set up Node (pinned)"
    );
    assert.ok(/node-version:\s*["']?20/.test(yml), "must pin a Node 20+ runtime");
  });

  it("deploys only after the tested build (needs: build)", () => {
    const yml = read(".github/workflows/pages.yml");
    assert.ok(/needs:\s*build/.test(yml), "deploy job must need the build job");
  });
});

describe("NIS-073 tests run first (failures block deploy)", () => {
  it("runs lint, validate, build:data, sync check and unit tests in the build job", () => {
    const yml = read(".github/workflows/pages.yml");
    for (const step of [
      "npm run lint",
      "npm run validate",
      "npm run build:data",
      "npm run check:sync",
      "npm test",
    ]) {
      assert.ok(yml.includes(step), `Pages build must run: ${step}`);
    }
    assert.ok(
      yml.includes("git diff --exit-code"),
      "Pages build must fail on generated drift via git diff"
    );
    assert.doesNotMatch(yml, /continue-on-error:\s*true/);
  });

  it("runs every test step before the artifact upload", () => {
    const yml = read(".github/workflows/pages.yml");
    const uploadAt = yml.indexOf("upload-pages-artifact");
    assert.ok(uploadAt !== -1, "Pages build must upload a Pages artifact");
    for (const step of [
      "npm run lint",
      "npm run validate",
      "npm run build:data",
      "npm run check:sync",
      "npm test",
    ]) {
      const at = yml.indexOf(step);
      assert.ok(at !== -1 && at < uploadAt, `${step} must run before the upload`);
    }
    const deployAt = yml.indexOf("deploy-pages");
    assert.ok(deployAt > uploadAt, "deploy must run after the artifact upload");
  });
});

describe("NIS-073 Pages artifact serves the app from the sub-path", () => {
  it("packages index.html plus the relative css/js/data/vendor trees", () => {
    const yml = read(".github/workflows/pages.yml");
    assert.ok(yml.includes("dist/"), "must stage a dist copy of the site");
    for (const entry of ["index.html", "css", "js", "data", "vendor"]) {
      assert.ok(yml.includes(entry), `assembly must include ${entry}`);
    }
    assert.ok(yml.includes(".nojekyll"), "must disable Jekyll so _-prefixed assets serve as-is");
    assert.ok(
      /path:\s*dist/.test(yml),
      "upload-pages-artifact must publish the staged dist directory"
    );
  });

  it("index.html uses only relative asset paths (works under /<repo>/)", () => {
    const html = read("index.html");
    assert.doesNotMatch(
      html,
      /(src|href)\s*=\s*["']\//,
      "no root-absolute paths: must work under the Pages /<repo>/ sub-path"
    );
    assert.doesNotMatch(
      html,
      /(src|href)\s*=\s*["']https?:\/\//,
      "no remote src/href: Pages deploy is self-contained"
    );
    assert.doesNotMatch(
      html,
      /<base\s+[^>]*href\s*=\s*["']\//i,
      "no absolute base href: relative resolution must hold under /<repo>/"
    );
    for (const src of ["css/tokens.css", "js/app.js", "data/generated/nis2-assessment.js", "vendor/chart.umd.min.js"]) {
      assert.ok(html.includes(src), `index.html must reference ${src} relatively`);
      assert.ok(exists(src), `relative reference must resolve in the repo: ${src}`);
    }
  });

  it("README Pages steps match the workflow (tests first, repo root, relative sub-path)", () => {
    const md = read("README.md");
    assert.ok(/tests?\s+first/i.test(md), "README must state the Pages workflow runs tests first");
    assert.ok(md.includes("main"), "README must state Pages deploys from main");
    assert.ok(/relative/i.test(md), "README must note paths are relative for the sub-path");
  });
});
