"use strict";

// NIS-071: strict CSP + no-external-requests test (NFR-1).
// Static (node --test) half of the privacy gate: the meta CSP must stay
// strict and no runtime file may open a network socket or reference a remote
// URL. The runtime (headless-browser) half lives in
// e2e/no-external-requests.spec.js, which asserts zero cross-origin requests
// at runtime; this file pins that spec in place so it cannot rot.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const lint = require("../scripts/lint.js");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function runtimeFiles() {
  const out = ["index.html"];
  for (const dir of ["js", "css"]) {
    const full = path.join(ROOT, dir);
    if (!fs.existsSync(full)) {
      continue;
    }
    for (const entry of fs.readdirSync(full).sort()) {
      if (entry.endsWith(".js") || entry.endsWith(".css")) {
        out.push(`${dir}/${entry}`);
      }
    }
  }
  return out;
}

describe("NIS-071 strict Content-Security-Policy (NFR-1)", () => {
  it("index.html carries a meta CSP (SPEC 2.5)", () => {
    const html = read("index.html");
    assert.ok(html.includes("Content-Security-Policy"), "CSP meta tag required");
    const { content } = lint.parseCspMeta(html);
    assert.ok(content, "CSP meta must have a content attribute");
  });

  it("CSP defaults to 'self' and bans remote/inline/eval sources", () => {
    const html = read("index.html");
    const errors = lint.lintCsp(html, "index.html");
    assert.deepEqual(errors, [], `strict CSP violations:\n${errors.join("\n")}`);
  });

  it("CSP includes the full strict directive set", () => {
    const html = read("index.html");
    const { content } = lint.parseCspMeta(html);
    const directives = lint.parseCspDirectives(content);
    for (const [name, expected] of Object.entries(lint.REQUIRED_CSP_DIRECTIVES)) {
      assert.ok(directives.has(name), `CSP must include directive: ${name}`);
      for (const token of expected) {
        assert.ok(
          directives.get(name).includes(token),
          `CSP "${name}" must include ${token}`
        );
      }
    }
  });

  it("CSP contains no unsafe-inline/unsafe-eval/wildcard/remote sources", () => {
    const html = read("index.html");
    const { content } = lint.parseCspMeta(html);
    for (const banned of ["'unsafe-inline'", "'unsafe-eval'", "http:", "https:", "ws:", "wss:"]) {
      assert.ok(!content.includes(banned), `CSP must not contain ${banned}`);
    }
    assert.doesNotMatch(content, /(^|[\s;])\*(?=$|[\s;])/, "CSP must not contain a * wildcard");
    assert.ok(!/script-src[^;]*blob:/i.test(content), "script-src must not allow blob:");
    assert.ok(!/script-src[^;]*data:/i.test(content), "script-src must not allow data:");
    assert.ok(!/style-src[^;]*data:/i.test(content), "style-src must not allow data:");
  });

  it("npm run lint enforces the strict CSP", () => {
    const html = read("index.html");
    assert.deepEqual(lint.lintCsp(html, "index.html"), []);
    // A weakened policy (remote script source) must fail the lint.
    const weakened = html.replace("script-src 'self'", "script-src 'self' https://cdn.example.com");
    assert.ok(lint.lintCsp(weakened, "index.html").length > 0, "weakened CSP must fail lintCsp");
    // A missing meta must fail the lint.
    assert.ok(
      lint.lintCsp("<html><head></head></html>", "index.html").length > 0,
      "missing CSP must fail lintCsp"
    );
  });
});

describe("NIS-071 no external requests at rest (NFR-1)", () => {
  it("index.html loads only relative same-origin assets", () => {
    const html = read("index.html");
    assert.doesNotMatch(html, /(src|href)\s*=\s*["']https?:\/\//, "no remote src/href");
    assert.doesNotMatch(html, /(src|href)\s*=\s*["']\/\/[^"'\s]/, "no protocol-relative src/href");
    assert.ok(html.includes('src="vendor/chart.umd.min.js"'), "vendored Chart.js via relative path");
    assert.ok(html.includes('src="data/generated/nis2-assessment.js"'), "generated data via relative path");
  });

  it("index.html has no inline scripts, styles or handlers (strict CSP holds)", () => {
    const html = read("index.html");
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc\s*=)[^>]*>/i, "no inline <script>");
    assert.doesNotMatch(html, /<style[\s>]/i, "no inline <style>");
    assert.doesNotMatch(html, /\son[a-z]+\s*=/i, "no inline event handlers");
    assert.doesNotMatch(html, /javascript\s*:/i, "no javascript: URLs");
  });

  it("no runtime file references a remote URL or CDN host", () => {
    const files = runtimeFiles();
    assert.ok(files.length > 5, `expected runtime files, got ${files.length}`);
    for (const rel of files) {
      const content = read(rel);
      const errors = lint.lintContent(rel, content);
      const remote = errors.filter((e) => /remote|CDN|protocol-relative|url\(\)/i.test(e));
      assert.deepEqual(remote, [], `${rel}: ${remote.join("; ")}`);
    }
  });

  it("no runtime file opens a network socket (fetch/XHR/WebSocket/EventSource/sendBeacon)", () => {
    const banned = [
      [/[^a-zA-Z]fetch\s*\(/, "fetch()"],
      ["XMLHttpRequest", "XMLHttpRequest"],
      [/[^a-zA-Z]WebSocket\s*\(/, "WebSocket"],
      [/[^a-zA-Z]EventSource\s*\(/, "EventSource"],
      ["sendBeacon", "sendBeacon"],
      ["importScripts(", "importScripts"],
    ];
    for (const rel of runtimeFiles()) {
      if (!rel.endsWith(".js") && rel !== "index.html") {
        continue;
      }
      const content = read(rel);
      for (const [pattern, label] of banned) {
        if (typeof pattern === "string") {
          assert.ok(!content.includes(pattern), `${rel} must not use ${label} (NFR-1)`);
        } else {
          assert.doesNotMatch(content, pattern, `${rel} must not use ${label} (NFR-1)`);
        }
      }
    }
  });

  it("css has no remote @import or url()", () => {
    for (const rel of runtimeFiles().filter((f) => f.endsWith(".css"))) {
      const content = read(rel);
      assert.doesNotMatch(content, /@import\s+["']https?:\/\//, `${rel}: no remote @import`);
      assert.doesNotMatch(content, /url\s*\(\s*["']?https?:\/\//i, `${rel}: no remote url()`);
      assert.doesNotMatch(content, /url\s*\(\s*["']?\/\//i, `${rel}: no protocol-relative url()`);
    }
  });

  it("lintContent flags network APIs and remote refs (guard against regression)", () => {
    assert.ok(lint.lintContent("js/x.js", "fetch('/data')").length > 0, "fetch must be flagged");
    assert.ok(lint.lintContent("js/x.js", "new XMLHttpRequest()").length > 0, "XHR must be flagged");
    assert.ok(lint.lintContent("js/x.js", "new WebSocket('wss://x')").length > 0, "WebSocket must be flagged");
    assert.ok(lint.lintContent("js/x.js", "navigator.sendBeacon('/t')").length > 0, "sendBeacon must be flagged");
    assert.ok(
      lint.lintContent("index.html", '<script src="https://cdn.example.com/a.js"></script>').length > 0,
      "remote src must be flagged"
    );
    assert.ok(
      lint.lintContent("css/a.css", "@import 'https://fonts.example.com/x';").length > 0,
      "remote @import must be flagged"
    );
  });
});

describe("NIS-071 Playwright no-external-requests spec (NFR-1 runtime half)", () => {
  it("e2e spec exists and asserts zero cross-origin requests", () => {
    const rel = "e2e/no-external-requests.spec.js";
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `missing ${rel}`);
    const spec = read(rel);
    assert.ok(spec.includes("request"), `${rel} must observe network requests`);
    assert.ok(/cross-origin|external/i.test(spec), `${rel} must name cross-origin/external requests`);
    // The spec must collect off-origin URLs and assert the list is empty.
    assert.ok(
      /toEqual\(\[\]\)|toHaveLength\(0\)|length.*0/.test(spec),
      `${rel} must assert the external-request list is empty`
    );
    assert.ok(/file:\/\//.test(spec), `${rel} must cover the file:// local run (SPEC 2.5)`);
  });

  it("playwright config + test:e2e script are wired", () => {
    assert.ok(fs.existsSync(path.join(ROOT, "playwright.config.js")), "missing playwright.config.js");
    const config = read("playwright.config.js");
    assert.ok(config.includes("testDir"), "playwright config must set testDir for the e2e directory");
    assert.ok(config.includes("webServer"), "playwright config must serve the repo for the NFR-1 spec");
    const pkg = JSON.parse(read("package.json"));
    assert.ok(pkg.scripts["test:e2e"], 'package.json must define test:e2e (runs the Playwright spec)');
    assert.match(pkg.scripts["test:e2e"], /playwright/, "test:e2e must invoke playwright");
    assert.match(pkg.scripts["test:e2e"], /no-external-requests/, "test:e2e must run the NFR-1 spec");
  });
});
