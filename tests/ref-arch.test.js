"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const NIS2 = require("../js/ref-arch.js");
const REPO_ROOT = path.resolve(__dirname, "..");

describe("Tab 4: Interactive Reference Architecture Studio (js/ref-arch.js)", () => {
  it("defines 3 team blueprints (devsecops, platform-ops, iam) with valid nodes and edges", () => {
    const bps = NIS2.refArch.BLUEPRINTS;
    assert.equal(bps.length, 3);
    assert.deepEqual(
      bps.map((b) => b.id),
      ["devsecops", "platform-ops", "iam"]
    );
    for (const bp of bps) {
      assert.ok(bp.nodes.length >= 5, `blueprint ${bp.id} needs >= 5 nodes`);
      const nodeIds = new Set(bp.nodes.map((n) => n.id));
      bp.nodes.forEach((n, idx) => {
        assert.equal(n.step, idx + 1);
        assert.ok(n.whatHappens.length > 20);
        assert.ok(n.governanceNote.length > 20);
        assert.ok(n.capabilities.length >= 3);
        assert.ok(n.auditEvidence.length >= 3);
        assert.ok(n.enisaControls.length >= 2);
      });
      for (const edge of bp.edges) {
        assert.ok(nodeIds.has(edge.from), `${bp.id} edge from unknown node: ${edge.from}`);
        assert.ok(nodeIds.has(edge.to), `${bp.id} edge to unknown node: ${edge.to}`);
      }
    }
  });

  it("maps every node's qId across all 3 blueprints to a real question ID in data/nis2-assessment.json", () => {
    const bank = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "data/nis2-assessment.json"), "utf8")
    );
    const byId = new Map(bank.domains.flatMap((d) => d.questions.map((q) => [q.id, q])));
    for (const bp of NIS2.refArch.BLUEPRINTS) {
      for (const node of bp.nodes) {
        for (const ctrl of node.enisaControls) {
          const q = byId.get(ctrl.qId);
          assert.ok(
            q,
            `blueprint ${bp.id} node ${node.id} references unknown question ID: ${ctrl.qId}`
          );
          assert.equal(
            q.enisaRef.replace(/^Annex\s+/, ""),
            ctrl.ref,
            `blueprint ${bp.id} node ${node.id} ref ${ctrl.ref} mismatches ${q.enisaRef} for ${ctrl.qId}`
          );
        }
      }
    }
  });

  it("updates SVG active state and Inspector Rail in place (no scroll-jumping rebuild) and switches blueprints", () => {
    function makeEl(tag) {
      const listeners = {};
      const attrs = {};
      const el = {
        tagName: tag.toUpperCase(),
        className: "",
        textContent: "",
        children: [],
        get firstChild() { return this.children[0] || null; },
        appendChild(c) { this.children.push(c); return c; },
        removeChild(c) {
          const idx = this.children.indexOf(c);
          if (idx !== -1) this.children.splice(idx, 1);
          return c;
        },
        setAttribute(k, v) {
          attrs[k] = String(v);
          if (k === "class") this.className = String(v);
        },
        getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
        addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
        click() { for (const fn of listeners.click || []) fn({}); },
      };
      return el;
    }
    function collectText(node) {
      let out = node.textContent || "";
      for (const c of node.children || []) out += " " + collectText(c);
      return out;
    }
    const doc = {
      createElement: makeEl,
      createElementNS(_ns, tag) { return makeEl(tag); },
      createTextNode(t) { return { textContent: String(t), children: [] }; },
    };
    const host = makeEl("div");
    function findAll(root, pred, out = []) {
      if (pred(root)) out.push(root);
      for (const c of root.children || []) findAll(c, pred, out);
      return out;
    }

    NIS2.refArch.setBlueprint(0);
    NIS2.refArch.setStage(0);
    NIS2.refArch.mount(host, doc);

    // Standalone copy check (no score-dependent strings)
    const rendered = collectText(host);
    assert.doesNotMatch(rendered, /Your score:/i);
    assert.doesNotMatch(rendered, /\bOn target\b/i);
    assert.match(rendered, /not tailored to your survey answers/i);

    // Keep reference to the SVG element to verify in-place updates (not torn down on Next click)
    const svgBefore = findAll(host, (n) => n.tagName === "SVG")[0];
    const nodes = findAll(host, (n) => n.getAttribute && n.getAttribute("data-stage-id"));
    assert.equal(nodes.length, 7);
    assert.equal(nodes[0].getAttribute("aria-pressed"), "true");

    // Click Next -> advances in place to Stage 2 (Git)
    const nextBtn = findAll(host, (n) => n.className && n.className.includes("nis2-ra-next-btn"))[0];
    nextBtn.click();
    const svgAfter = findAll(host, (n) => n.tagName === "SVG")[0];
    assert.equal(svgBefore, svgAfter, "SVG must update in place without rebuilding the studio");
    assert.equal(nodes[1].getAttribute("aria-pressed"), "true");
    assert.equal(nodes[0].getAttribute("aria-pressed"), "false");

    // Direct SVG node click on Stage 5 (TPA)
    nodes[4].click();
    assert.equal(nodes[4].getAttribute("aria-pressed"), "true");
    const railTitle = findAll(host, (n) => n.className === "nis2-ra-rail-title")[0];
    assert.match(railTitle.textContent, /TPA/);

    // Toggle Artifact Passport mode -> renders concrete nis2-assessment passport stamp in place
    const passportBtn = findAll(host, (n) => n.className && n.className.includes("nis2-ra-mode-btn") && n.textContent === "Artifact Passport")[0];
    assert.ok(passportBtn, "Blueprint 1 should expose Artifact Passport toggle");
    passportBtn.click();
    const passportCard = findAll(host, (n) => n.className === "nis2-ra-passport")[0];
    assert.ok(passportCard, "Artifact Passport card should render in Inspector Rail");
    assert.match(collectText(passportCard), /nis2-assessment:latest/);

    // Foundation node uses FOUNDATION pill instead of sequential step number
    assert.match(collectText(nodes[6]), /FOUNDATION/);

    // Cross-blueprint jump link switches directly to platform-ops
    const jumpOps = findAll(host, (n) => n.getAttribute && n.getAttribute("data-jump-blueprint") === "platform-ops")[0];
    assert.ok(jumpOps, "Cross-blueprint jump link to platform-ops should exist");
    jumpOps.click();
    const opsNodes = findAll(host, (n) => n.getAttribute && n.getAttribute("data-stage-id"));
    assert.equal(opsNodes.length, 6);
    assert.equal(opsNodes[0].getAttribute("data-stage-id"), "satellite");

    // Switch blueprint to IAM (index 2)
    const iamBtn = findAll(host, (n) => n.getAttribute && n.getAttribute("data-blueprint-id") === "iam")[0];
    iamBtn.click();
    const iamNodes = findAll(host, (n) => n.getAttribute && n.getAttribute("data-stage-id"));
    assert.equal(iamNodes.length, 5);
    assert.equal(iamNodes[0].getAttribute("data-stage-id"), "hr-dir");
  });

  it("stays a classic script with no fetch, ES modules, or HTML-string sinks", () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, "js/ref-arch.js"), "utf8");
    assert.doesNotMatch(src, /\bfetch\s*\(/);
    assert.doesNotMatch(src, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
    assert.doesNotMatch(src, /^\s*(import|export)\s/m);
  });
});
