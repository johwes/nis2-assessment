"use strict";

// NIS-074: Containerfile (ubi9/httpd-24) and OpenShift deploy notes.
// Acceptance: the image runs as non-root and serves the app. Notes include
// a Route or Deployment example. Uses node --test only (no container engine
// required: the test pins the static Containerfile/docs contract).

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

describe("NIS-074 Containerfile serves the static app as non-root", () => {
  it("Containerfile exists at the repo root (SPEC 2.3 layout)", () => {
    assert.ok(exists("Containerfile"), "missing Containerfile at repo root");
  });

  it("is based on ubi9/httpd-24", () => {
    const cf = read("Containerfile");
    assert.match(cf, /FROM\s+registry\.access\.redhat\.com\/ubi9\/httpd-24/, "Containerfile must be FROM registry.access.redhat.com/ubi9/httpd-24");
  });

  it("copies the static site (index.html + css/js/data/vendor) and nothing else", () => {
    const cf = read("Containerfile");
    assert.ok(cf.includes("index.html"), "Containerfile must copy index.html");
    for (const dir of ["css/", "js/", "data/", "vendor/"]) {
      assert.ok(cf.includes(dir), `Containerfile must copy ${dir}`);
    }
    // Keep the image a static site: no server code, tests or tooling copied.
    assert.doesNotMatch(cf, /COPY[^\n]*node_modules/, "Containerfile must not copy node_modules");
    assert.doesNotMatch(cf, /COPY[^\n]*\.git\b/, "Containerfile must not copy .git");
  });

  it("runs as non-root (final USER is 1001, never root)", () => {
    const cf = read("Containerfile");
    const users = [...cf.matchAll(/^\s*USER\s+(\S+)/gim)].map((m) => m[1].trim());
    assert.ok(users.length > 0, "Containerfile must set USER");
    assert.equal(users[users.length - 1], "1001", `final USER must be 1001 (non-root), got "${users[users.length - 1]}"`);
    assert.ok(!users.includes("0") || users[users.length - 1] !== "0", "runtime USER must not be root");
    assert.ok(users.includes("1001"), "Containerfile must drop to USER 1001");
  });

  it("serves HTTP on the non-privileged port 8080 (httpd-24 default)", () => {
    const cf = read("Containerfile");
    assert.ok(/EXPOSE\s+8080/.test(cf), "Containerfile must EXPOSE 8080");
    assert.doesNotMatch(cf, /EXPOSE\s+80\b(?!\d)/, "Containerfile must not EXPOSE privileged port 80 (non-root cannot bind it)");
  });

  it("fixes permissions for OpenShift arbitrary UIDs (group root readable)", () => {
    const cf = read("Containerfile");
    const permutes = /chgrp\s+-R\s+0|chown\s+-R\s+[^ \n]*:0|chmod\s+-R\s+g=u|--chown=\S*:0/.test(cf);
    assert.ok(permutes, "Containerfile must grant group-0 access (chgrp/chown :0 or chmod g=u / --chown) so OpenShift random UIDs can read the docroot");
  });

  it("keeps the base image runtime command (serves the app)", () => {
    const cf = read("Containerfile");
    assert.ok(/CMD\s+.*run-httpd/.test(cf), "Containerfile must run the httpd foreground command (run-httpd)");
  });
});

describe("NIS-074 OpenShift deploy notes with Route/Deployment example", () => {
  it("docs/openshift.md exists", () => {
    assert.ok(exists("docs/openshift.md"), "missing docs/openshift.md");
  });

  it("documents build and run (podman/docker, port 8080, non-root check)", () => {
    const md = read("docs/openshift.md");
    assert.ok(/podman build|docker build/.test(md), "notes must show how to build the image");
    assert.ok(/Containerfile/.test(md), "notes must reference the Containerfile");
    assert.ok(md.includes("8080"), "notes must name port 8080");
    assert.ok(/1001|non-root/i.test(md), "notes must state the image runs as non-root (UID 1001)");
  });

  it("includes a Route example", () => {
    const md = read("docs/openshift.md");
    assert.ok(/kind:\s*Route/.test(md), "notes must include a Route example (kind: Route)");
    assert.ok(/route\.openshift\.io\/v1/.test(md), "Route example must use apiVersion route.openshift.io/v1");
    assert.ok(/targetPort/.test(md), "Route example must map to the Service targetPort (8080/http)");
  });

  it("includes a Deployment (or equivalent workload) example", () => {
    const md = read("docs/openshift.md");
    assert.ok(/kind:\s*(Deployment|DeploymentConfig)/.test(md), "notes must include a Deployment (or DeploymentConfig) example");
    assert.ok(/containerPort:\s*8080/.test(md), "workload example must expose containerPort 8080");
    assert.ok(/runAsNonRoot:\s*true/.test(md), "workload example must set runAsNonRoot: true");
  });

  it("README points at the container image and the OpenShift notes", () => {
    const md = read("README.md");
    assert.ok(/Containerfile|Container image/i.test(md), "README must mention the container image");
    assert.ok(/OpenShift/i.test(md), "README must mention OpenShift");
    assert.ok(md.includes("docs/openshift.md"), "README must link to docs/openshift.md");
    assert.ok(md.includes("8080"), "README must name the serve port 8080");
  });

  it(".dockerignore keeps the build context clean", () => {
    assert.ok(exists(".dockerignore"), "missing .dockerignore");
    const ign = read(".dockerignore");
    assert.ok(ign.includes("node_modules"), ".dockerignore must exclude node_modules");
    assert.ok(ign.includes(".git"), ".dockerignore must exclude .git");
  });
});
