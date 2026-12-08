"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const NIS2 = require("../js/ref-arch.js");
const REPO_ROOT = path.resolve(__dirname, "..");

describe("Tab 4: Interactive Reference Architecture (js/ref-arch.js)", () => {
  it("defines 6 ordered stages covering Lightwell, Git, Base/Quay, RHTAP/RHTAS/Conforma, TPA, and GitOps/OpenShift/RHACS", () => {
    const stages = NIS2.refArch.STAGES;
    assert.equal(stages.length, 6);
    assert.deepEqual(
      stages.map((s) => s.id),
      ["lightwell", "git-sot", "base-registry", "pipeline", "tpa", "runtime"]
    );
    stages.forEach((s, idx) => {
      assert.equal(s.step, idx + 1);
      assert.ok(s.whatHappens.length > 20);
      assert.ok(s.governanceNote.length > 20);
      assert.ok(s.capabilities.length >= 3);
      assert.ok(s.auditEvidence.length >= 3);
      assert.ok(s.enisaControls.length >= 2);
    });
  });

  it("maps every stage's qId to a real question ID in data/nis2-assessment.json", () => {
    const bank = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "data/nis2-assessment.json"), "utf8")
    );
    const validIds = new Set(bank.domains.flatMap((d) => d.questions.map((q) => q.id)));
    for (const stage of NIS2.refArch.STAGES) {
      for (const ctrl of stage.enisaControls) {
        assert.ok(
          validIds.has(ctrl.qId),
          `stage ${stage.id} references unknown question ID: ${ctrl.qId}`
        );
      }
    }
  });

  it("computes live gap stats accurately against survey responses", () => {
    const lightwell = NIS2.refArch.STAGES[0];
    const stats = NIS2.refArch.stageGapStats(lightwell, {
      hasAnswers: true,
      target: 3,
      responses: {
        "5-1-supply-chain-policy": { score: 1 },
        "6-1-secure-acquisition": { score: 3 },
        "6-6-patch-management": { score: 2 },
        "6-9-malware-protection": { score: 4 },
      },
    });
    assert.equal(stats.gaps, 2);
    assert.equal(stats.met, 2);
    assert.equal(stats.answered, 4);
    assert.equal(stats.total, 4);

    // Partial answers (1 of 4 met, 0 gaps) must report answered=1 (not falsely "On target").
    const partial = NIS2.refArch.stageGapStats(lightwell, {
      hasAnswers: true,
      target: 3,
      responses: {
        "5-1-supply-chain-policy": { score: 3 },
      },
    });
    assert.equal(partial.gaps, 0);
    assert.equal(partial.met, 1);
    assert.equal(partial.answered, 1);
    assert.equal(partial.total, 4);
  });

  it("supports guided tour navigation and direct POI clicks via fake DOM", () => {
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
        setAttribute(k, v) { attrs[k] = String(v); },
        getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
        addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
        click() { for (const fn of listeners.click || []) fn({}); },
      };
      return el;
    }
    const doc = {
      createElement: makeEl,
      createTextNode(t) { return { textContent: String(t), children: [] }; },
    };
    const host = makeEl("div");
    function findAll(root, pred, out = []) {
      if (pred(root)) out.push(root);
      for (const c of root.children || []) findAll(c, pred, out);
      return out;
    }

    NIS2.refArch.setStage(0);
    NIS2.refArch.mount(host, doc);

    // Stage 1 is initially active
    let nodes = findAll(host, (n) => n.getAttribute && n.getAttribute("data-stage-id"));
    assert.equal(nodes.length, 6);
    assert.equal(nodes[0].getAttribute("aria-pressed"), "true");
    assert.equal(nodes[1].getAttribute("aria-pressed"), "false");

    // Click Next Stage -> advances to Stage 2 (Git)
    const nextBtn = findAll(host, (n) => n.className && n.className.includes("nis2-ra-tour-primary"))[0];
    nextBtn.click();
    nodes = findAll(host, (n) => n.getAttribute && n.getAttribute("data-stage-id"));
    assert.equal(nodes[1].getAttribute("aria-pressed"), "true");
    assert.equal(nodes[0].getAttribute("aria-pressed"), "false");

    // Direct POI click on Stage 5 (TPA) -> jumps to Stage 5
    nodes[4].click();
    nodes = findAll(host, (n) => n.getAttribute && n.getAttribute("data-stage-id"));
    assert.equal(nodes[4].getAttribute("aria-pressed"), "true");
    const title = findAll(host, (n) => n.className === "nis2-ra-detail-title")[0];
    assert.match(title.textContent, /TPA/);
  });

  it("stays a classic script with no fetch, ES modules, or HTML-string sinks", () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, "js/ref-arch.js"), "utf8");
    assert.doesNotMatch(src, /\bfetch\s*\(/);
    assert.doesNotMatch(src, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
    assert.doesNotMatch(src, /^\s*(import|export)\s/m);
  });
});
