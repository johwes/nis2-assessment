"use strict";

// NIS-005: Vendor Chart.js 4.x.
// Acceptance: pinned vendor/chart.umd.min.js with Chart.js's MIT licence
// text in vendor/. No runtime CDN reference.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function pinnedVersion() {
  const readme = read("vendor/README.md");
  const match = readme.match(/Chart\.js\s+(\d+\.\d+\.\d+)/);
  assert.ok(match, "vendor/README.md must record the pinned Chart.js version");
  return match[1];
}

describe("NIS-005 vendored Chart.js bundle", () => {
  it("vendor/chart.umd.min.js exists and is the real pinned bundle (not a stub)", () => {
    const file = path.join(ROOT, "vendor/chart.umd.min.js");
    assert.ok(fs.existsSync(file), "missing vendor/chart.umd.min.js");
    const stat = fs.statSync(file);
    assert.ok(stat.size > 100 * 1024, `bundle too small (${stat.size} bytes); expected the real minified UMD bundle`);
    const code = read("vendor/chart.umd.min.js");
    const version = pinnedVersion();
    assert.ok(code.includes(`Chart.js v${version}`), `bundle header must contain the pinned version (Chart.js v${version})`);
    assert.ok(!code.includes("Placeholder for the vendored Chart.js"), "stub placeholder must be replaced by the real bundle");
  });

  it("bundle is a classic UMD script (no ES import/export) and defines window.Chart", () => {
    const code = read("vendor/chart.umd.min.js");
    assert.doesNotMatch(code, /^\s*import\s+/m, "vendored bundle must not use ES import syntax");
    assert.doesNotMatch(code, /^\s*export\s+(default|const|let|var|function|class|\{)/m, "vendored bundle must not use ES export syntax");
    const sandbox = {};
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox, { filename: "chart.umd.min.js" });
    assert.ok(sandbox.Chart, "bundle must define a global Chart when loaded as a classic script");
    assert.equal(typeof sandbox.Chart, "function", "Chart must be a constructor/function");
  });

  it("exposed Chart.version matches the pinned 4.x version", () => {
    const version = pinnedVersion();
    assert.match(version, /^4\./, "pinned version must stay on the Chart.js 4.x line (SPEC section 2.2)");
    const code = read("vendor/chart.umd.min.js");
    const sandbox = {};
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox, { filename: "chart.umd.min.js" });
    assert.ok(sandbox.Chart.version, "Chart.version must be defined");
    assert.equal(sandbox.Chart.version, version, "Chart.version must equal the version pinned in vendor/README.md");
    assert.ok(sandbox.Chart.defaults, "Chart.defaults must exist (radar chart support for NIS-021)");
  });

  it("MIT licence text is vendored alongside the bundle", () => {
    const candidates = ["vendor/Chart.js-LICENSE.md", "vendor/LICENSE-Chart.js", "vendor/LICENSE-Chart.js.md", "vendor/LICENSE.md"];
    const found = candidates.find((rel) => fs.existsSync(path.join(ROOT, rel)));
    assert.ok(found, `missing Chart.js licence text in vendor/ (looked for ${candidates.join(", ")})`);
    const licence = read(found);
    assert.match(licence, /MIT/i, "licence file must mention MIT");
    assert.match(licence, /Chart\.js/, "licence file must mention Chart.js");
    assert.match(licence, /Permission is hereby granted/, "licence file must contain the MIT grant text");
  });

  it("vendor/README.md records version, source and integrity", () => {
    const readme = read("vendor/README.md");
    const version = pinnedVersion();
    assert.ok(readme.includes("chart.umd.min.js"), "vendor/README.md must name the vendored file");
    assert.ok(readme.includes(version), "vendor/README.md must record the pinned version");
    assert.ok(readme.includes("chart.js@"), "vendor/README.md must record the upstream source");
    assert.match(readme, /SHA-256/i, "vendor/README.md must record the file hash");
  });
});

describe("NIS-005 no runtime CDN reference (NFR-1)", () => {
  it("index.html loads the vendored bundle via a relative path with no remote URLs", () => {
    const html = read("index.html");
    assert.ok(html.includes('src="vendor/chart.umd.min.js"'), "index.html must load vendor/chart.umd.min.js via a relative path");
    assert.doesNotMatch(html, /(src|href)\s*=\s*["']https?:\/\//, "index.html must not reference remote src/href URLs");
    for (const host of ["cdn.jsdelivr.net", "unpkg.com", "fonts.googleapis.com"]) {
      assert.ok(!html.includes(host), `index.html must not reference CDN host: ${host}`);
    }
  });

  it("no runtime js/css references a CDN host or remote import", () => {
    const dirs = ["js", "css"];
    const files = [];
    for (const dir of dirs) {
      const full = path.join(ROOT, dir);
      if (!fs.existsSync(full)) {
        continue;
      }
      for (const entry of fs.readdirSync(full)) {
        if (entry.endsWith(".js") || entry.endsWith(".css")) {
          files.push(path.join(dir, entry));
        }
      }
    }
    assert.ok(files.length > 0, "expected runtime js/css files to scan");
    for (const rel of files) {
      const content = read(rel);
      for (const host of ["cdn.jsdelivr.net", "unpkg.com", "fonts.googleapis.com"]) {
        assert.ok(!content.includes(host), `${rel} must not reference CDN host: ${host}`);
      }
      assert.doesNotMatch(content, /(src|href)\s*=\s*["']https?:\/\//, `${rel}: no remote src/href`);
      assert.doesNotMatch(content, /@import\s+["']https?:\/\//, `${rel}: no remote @import`);
    }
  });
});
