import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildProductFixture } from "./lib/product-fixture.mjs";
import {
  computeCatalog,
  loadProductManifest,
  saveCatalog,
} from "./lib/product-core.mjs";

const PRODUCT_MJS = fileURLToPath(new URL("./product.mjs", import.meta.url));

function run(args, fixtureRoot) {
  return execFileSync(process.execPath, [PRODUCT_MJS, ...args, "--project", fixtureRoot], {
    encoding: "utf8",
  });
}

test("scan proposes the members, names the junk candidate, refuses the worktree", () => {
  const fx = buildProductFixture();
  rmSync(join(fx.root, ".product", "product.json"));
  try {
    const text = run(["scan"], fx.root);
    assert.match(text, /\+ alpha \(repo\)/);
    assert.match(text, /\+ beta \(repo\)/);
    assert.match(text, /\+ notes \(docs\)/);
    assert.match(text, /~ tags-tmp-sandbox — tmp pattern/);
    assert.match(text, /– wt-alpha-verify — worktree/);
    assert.match(text, /--write creates product\.json/);
  } finally {
    fx.cleanup();
  }
});

test("scan --write creates the manifest; an existing one switches to delta mode", () => {
  const fx = buildProductFixture();
  try {
    const manifestPath = join(fx.root, ".product", "product.json");
    rmSync(manifestPath);
    assert.equal(existsSync(manifestPath), false);
    const text = run(["scan", "--write"], fx.root);
    assert.match(text, /written:/);
    const written = JSON.parse(readFileSync(manifestPath, "utf8"));
    assert.equal(written.product, basename(fx.root));
    assert.equal(written.excludes.length, 0, "junk candidates are never baked into excludes");
    assert.deepEqual(written.members.map((m) => m.name).sort(), ["alpha", "beta", "notes"]);
    const delta = run(["scan"], fx.root);
    assert.match(delta, /manifest exists/);
    assert.match(delta, /= alpha \(repo\) — registered/);
    assert.equal(readFileSync(manifestPath, "utf8"), JSON.stringify(written, null, 2));
  } finally {
    fx.cleanup();
  }
});

test("status prints the member table and the drift line", () => {
  const fx = buildProductFixture();
  try {
    const m = loadProductManifest(fx.manifestPath);
    saveCatalog(fx.root, computeCatalog(fx.root, m));
    const text = run(["status"], fx.root);
    assert.match(text, /product fixture — 3 members/);
    assert.match(text, /alpha\s+repo\s+[0-9a-f]{7}/);
    assert.match(text, /notes\s+docs\s+—\s+[0-9a-f]{8}/);
    assert.match(text, /manifest: current/);
  } finally {
    fx.cleanup();
  }
});

test("status --why names the layer and pattern that hide a path", () => {
  const fx = buildProductFixture();
  try {
    const hidden = run(["status", "--why", "alpha/node_modules/dep/index.js"], fx.root);
    assert.match(hidden, /hidden by Layer 0 \(dir\): "node_modules" · member: alpha/);
    const visible = run(["status", "--why", "tags-tmp-sandbox/scratch.md"], fx.root);
    assert.match(visible, /visible, no rule matches it · member: \(root\)/);
    const outside = run(["status", "--why", "C:/elsewhere/x.md"], fx.root).trim();
    assert.match(outside, /outside the product root/);
  } finally {
    fx.cleanup();
  }
});

test("status without a manifest exits non-zero with direction", () => {
  const fx = buildProductFixture();
  try {
    rmSync(join(fx.root, ".product", "product.json"));
    assert.throws(() => run(["status"], fx.root), /no product\.json above/);
  } finally {
    fx.cleanup();
  }
});
