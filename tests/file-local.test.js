"use strict";

// NIS-072: verify `file://` local-run support per SPEC 2.5 and wire
// `npm run gate`.
// Acceptance: after a fresh `git clone`, double-clicking `index.html` works
// in Chromium/Firefox/WebKit with no server and no network; Playwright runs
// E2E against both `file://` and a static server; `npm run gate`
// (`lint && test && build:data && git diff --exit-code data/generated &&
// test:e2e`) passes.
//
// Static (`node --test`) half of the gate: every constraint that can be
// checked without a browser is pinned here so the file:// run cannot rot.
// The runtime half lives in e2e/no-external-requests.spec.js (opens file://
// directly plus the static server on all three engines).

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

// All classic-script src values in index.html, in document order.
function scriptSrcs(html) {
  const out = [];
  const re = /<script[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    out.push(match[1]);
  }
  return out;
}

function linkHrefs(html) {
  const out = [];
  const re = /<link[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    out.push(match[1]);
  }
  return out;
}

describe("NIS-072 file:// local run (SPEC 2.5 static constraints)", () => {
  it("index.html loads only classic relative scripts (no modules, no fetch, no remote)", () => {
    const html = read("index.html");
    assert.doesNotMatch(html, /type\s*=\s*["']module["']/i, "no ES modules: file:// blocks module imports");
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc\s*=)[^>]*>/i, "no inline scripts: strict CSP + file:// safe");
    assert.doesNotMatch(html, /fetch\s*\(/, "no fetch(): file:// blocks fetch of local JSON");
    assert.doesNotMatch(html, /(src|href)\s*=\s*["']https?:\/\//, "no remote src/href: no network on file://");
    assert.doesNotMatch(html, /(src|href)\s*=\s*["']\/\/[^"'\s]/, "no protocol-relative URLs");
    assert.doesNotMatch(html, /(src|href)\s*=\s*["']\//, "no root-absolute paths: must work under /<repo>/ subpath and file://");
    assert.doesNotMatch(html, /(src|href)\s*=\s*["']file:/i, "no hardcoded file: URLs: double-click supplies the scheme");
  });

  it("every script src resolves to a committed file from a fresh clone", () => {
    const html = read("index.html");
    const srcs = scriptSrcs(html);
    assert.ok(srcs.length >= 5, `expected classic script tags, got ${srcs.length}`);
    for (const src of srcs) {
      assert.ok(!src.startsWith("/"), `script src must be relative (got ${src})`);
      assert.ok(!/^https?:\/\//i.test(src), `script src must not be remote (got ${src})`);
      assert.ok(exists(src), `script src must resolve from repo root without a server: ${src}`);
    }
    // SPEC 2.5 load order: generated data first, then vendor, then app code.
    assert.ok(srcs.includes("data/generated/nis2-assessment.js"), "must load generated assessment data");
    assert.ok(srcs.includes("data/generated/redhat-solutions.js"), "must load generated solutions data");
    assert.ok(srcs.includes("vendor/chart.umd.min.js"), "must load vendored Chart.js via relative path");
    assert.ok(srcs.includes("js/app.js"), "must load the app bootstrap");
  });

  it("every stylesheet link resolves relatively (print + screen, no server needed)", () => {
    const html = read("index.html");
    const hrefs = linkHrefs(html).filter((h) => h.endsWith(".css"));
    assert.ok(hrefs.length >= 2, `expected stylesheet links, got ${hrefs.length}`);
    for (const href of hrefs) {
      assert.ok(!href.startsWith("/"), `stylesheet href must be relative (got ${href})`);
      assert.ok(exists(href), `stylesheet href must resolve without a server: ${href}`);
    }
  });

  it("generated data bundles are committed, classic and round-trip the JSON sources", () => {
    for (const [src, dest, globalName] of [
      ["data/nis2-assessment.json", "data/generated/nis2-assessment.js", "NIS2_ASSESSMENT"],
      ["data/redhat-solutions.json", "data/generated/redhat-solutions.js", "NIS2_SOLUTIONS"],
      ["data/samples/sample-assessment.json", "data/generated/sample-assessment.js", "NIS2_SAMPLE_ASSESSMENT"],
    ]) {
      assert.ok(exists(src), `missing editable source (fresh clone must include it): ${src}`);
      assert.ok(exists(dest), `missing generated bundle (must be committed so file:// runs with no tooling): ${dest}`);
      const js = read(dest);
      assert.doesNotMatch(js, /^\s*import\s+/m, `${dest}: no ES import (file:// blocks modules)`);
      assert.doesNotMatch(js, /^\s*export\s+/m, `${dest}: no ES export (file:// blocks modules)`);
      assert.doesNotMatch(js, /fetch\s*\(/, `${dest}: no fetch`);
      const expected = JSON.parse(read(src));
      const factory = new Function(
        "window",
        "globalThis",
        `${js}\nreturn window.${globalName} || globalThis.${globalName};`
      );
      const fakeWindow = {};
      assert.deepEqual(factory(fakeWindow, fakeWindow), expected, `${dest} must round-trip ${src}`);
    }
  });

  it("generated bundles are tracked by git (fresh clone has them with no build step)", () => {
    let tracked = "";
    try {
      tracked = execFileSync("git", ["ls-files", "data/generated"], { cwd: ROOT, encoding: "utf8" });
    } catch (err) {
      assert.fail(`git ls-files failed: ${err.message}`);
    }
    for (const rel of [
      "data/generated/nis2-assessment.js",
      "data/generated/redhat-solutions.js",
      "data/generated/sample-assessment.js",
    ]) {
      assert.ok(tracked.split("\n").includes(rel), `${rel} must be committed (git ls-files) so file:// works after a fresh clone`);
    }
  });

  it("runtime js avoids file://-breaking APIs (fetch, ES modules)", () => {
    const jsDir = path.join(ROOT, "js");
    const files = fs.readdirSync(jsDir).filter((f) => f.endsWith(".js"));
    assert.ok(files.length >= 5, `expected runtime js files, got ${files.length}`);
    for (const file of files) {
      const content = read(`js/${file}`);
      assert.doesNotMatch(content, /fetch\s*\(/, `js/${file}: no fetch (blocked on file://)`);
      const withoutGuard = content
        .split("\n")
        .filter((line) => !line.includes("module.exports"))
        .join("\n");
      assert.doesNotMatch(
        withoutGuard,
        /^\s*import\s+[^=]/m,
        `js/${file}: no ES import (blocked on file://)`
      );
      assert.doesNotMatch(
        withoutGuard,
        /^\s*export\s+(default|const|let|var|function|class|\{)/m,
        `js/${file}: no ES export (blocked on file://)`
      );
    }
  });

  it("localStorage access is guarded (file:// may scope or block storage per path)", () => {
    const content = read("js/state.js");
    assert.ok(content.includes("localStorage"), "state.js must use localStorage for autosave");
    assert.ok(content.includes("try"), "state.js must guard storage access with try/catch for file:// restrictions");
    assert.ok(
      /catch/.test(content),
      "state.js must fall back gracefully when storage is unavailable"
    );
  });

  it("CSP is a meta tag (enforceable from file:// with no headers)", () => {
    const html = read("index.html");
    assert.ok(
      html.includes('<meta http-equiv="Content-Security-Policy"'),
      "CSP must be a meta tag so it holds on file:// (no response headers on double-click)"
    );
  });
});

describe("NIS-072 Playwright covers both file:// and static server", () => {
  it("e2e spec opens file:// directly and the served app", () => {
    const rel = "e2e/no-external-requests.spec.js";
    assert.ok(exists(rel), `missing ${rel}`);
    const spec = read(rel);
    assert.ok(/file:\/\//.test(spec), `${rel} must open a file:// URL (SPEC 2.5 direct double-click)`);
    assert.ok(/baseURL/.test(spec), `${rel} must also run against the static server via baseURL`);
    assert.ok(/no-external-requests|external/i.test(spec), `${rel} must assert zero cross-origin requests`);
  });

  it("playwright config serves the repo root with all three engines", () => {
    assert.ok(exists("playwright.config.js"), "missing playwright.config.js");
    const config = read("playwright.config.js");
    assert.ok(config.includes("e2e"), "playwright testDir must point at the e2e directory");
    assert.ok(config.includes("webServer"), "playwright must serve the repo for the http half of the gate");
    assert.ok(config.includes("cwd"), "playwright webServer must pin cwd to the repo root");
    assert.ok(!config.includes('".."') && !config.includes("'..'"), "webServer cwd must be the repo root itself, not its parent");
    for (const browser of ["chromium", "firefox", "webkit"]) {
      assert.ok(
        config.includes(browser),
        `playwright config must include ${browser} (SPEC 2.5: double-click works in Chromium/Firefox/WebKit)`
      );
    }
    // Load the config and assert the resolved values (guard against drift
    // between the source text above and the actual module behaviour).
    const loaded = require("../playwright.config.js");
    assert.ok(
      String(loaded.testDir).endsWith("e2e"),
      `testDir must resolve to the e2e dir (got ${loaded.testDir})`
    );
    assert.equal(
      path.resolve(loaded.webServer.cwd),
      ROOT,
      `webServer cwd must resolve to the repo root (got ${loaded.webServer.cwd})`
    );
    const names = (loaded.projects || []).map((p) => p.name).sort();
    assert.deepEqual(names, ["chromium", "firefox", "webkit"], "gate must run e2e on Chromium, Firefox and WebKit");
  });

  it("test:e2e script invokes playwright on the NFR-1 spec", () => {
    const pkg = JSON.parse(read("package.json"));
    assert.ok(pkg.scripts["test:e2e"], "package.json must define test:e2e");
    assert.match(pkg.scripts["test:e2e"], /playwright/, "test:e2e must invoke playwright");
    assert.match(
      pkg.scripts["test:e2e"],
      /no-external-requests/,
      "test:e2e must run the NFR-1 no-external-requests spec (file:// + server)"
    );
  });
});

describe("NIS-072 npm run gate wiring (SPEC 2.5 full gate)", () => {
  it("package.json defines gate as lint && test && build:data && git diff && test:e2e in order", () => {
    const pkg = JSON.parse(read("package.json"));
    assert.ok(pkg.scripts.gate, 'package.json must define a "gate" script (AGENTS.md section 3)');
    const gate = pkg.scripts.gate;
    const wanted = [
      "npm run lint",
      "npm test",
      "npm run build:data",
      "git diff --exit-code data/generated",
      "npm run test:e2e",
    ];
    let cursor = -1;
    for (const step of wanted) {
      const at = gate.indexOf(step);
      assert.ok(at !== -1, `gate must include: ${step} (got "${gate}")`);
      assert.ok(at > cursor, `gate steps must run in order; "${step}" is out of order in "${gate}"`);
      cursor = at;
    }
  });

  it("playwright is a pinned devDependency (runtime stays dependency-free)", () => {
    const pkg = JSON.parse(read("package.json"));
    assert.deepEqual(pkg.dependencies || {}, {}, "runtime must stay dependency-free (SPEC 2.2)");
    assert.ok(
      pkg.devDependencies && pkg.devDependencies["@playwright/test"],
      "devDependencies must pin @playwright/test so the gate can run e2e"
    );
  });
});
