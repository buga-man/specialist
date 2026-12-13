import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { buildProductFixture, fixtureCommit } from "../../skills/product-index/scripts/lib/product-fixture.mjs";
import { computeCatalog, loadProductManifest, saveCatalog } from "../../skills/product-index/scripts/lib/product-core.mjs";
import { findMember, gateVerdict } from "./product-gate-core.mjs";

test("a non-member session stays silent — foreign members are never scanned", () => {
  const fx = buildProductFixture();
  try {
    assert.deepEqual(gateVerdict(fx.worktreeDir).lines, []);
    const plain = mkdtempSync(join(tmpdir(), "no-product-gate-"));
    try {
      assert.deepEqual(gateVerdict(plain).lines, []);
    } finally {
      rmSync(plain, { recursive: true, force: true });
    }
  } finally {
    fx.cleanup();
  }
});

test("a member with a moved head updates the stamp silently", () => {
  const fx = buildProductFixture();
  try {
    const m = loadProductManifest(fx.manifestPath);
    mkdirSync(join(fx.members.alpha, ".kbindex"), { recursive: true });
    saveCatalog(fx.root, computeCatalog(fx.root, m));
    fixtureCommit(fx.members.alpha, "move the head");
    const { lines } = gateVerdict(fx.members.alpha);
    assert.deepEqual(lines, []);
    const catalog = JSON.parse(readFileSync(join(fx.root, ".product", "members.json"), "utf8"));
    const live = computeCatalog(fx.root, m);
    assert.equal(catalog.members.alpha.head, live.members.alpha.head);
  } finally {
    fx.cleanup();
  }
});

test("a manifest drift produces the advisory line; a missing index the other one", () => {
  const fx = buildProductFixture();
  try {
    const missing = gateVerdict(fx.members.alpha);
    assert.equal(missing.lines.length, 1);
    assert.match(missing.lines[0], /не собран — product build \(обязательно/);
    mkdirSync(join(fx.members.alpha, ".kbindex"), { recursive: true });
    const m = loadProductManifest(fx.manifestPath);
    saveCatalog(fx.root, computeCatalog(fx.root, m));
    const manifestPath = fx.manifestPath;
    const original = readFileSync(manifestPath, "utf8");
    const parsed = JSON.parse(original);
    parsed.excludes = ["tags-tmp-sandbox/**"];
    writeFileSync(manifestPath, JSON.stringify(parsed, null, 2));
    const drifted = gateVerdict(fx.members.alpha);
    assert.equal(drifted.lines.length, 1);
    assert.match(drifted.lines[0], /манифест менялся — product build \(желательно\)/);
    writeFileSync(manifestPath, original);
  } finally {
    fx.cleanup();
  }
});

test("a corrupt catalog takes the rebuild path in silence; the verdict is fast", () => {
  const fx = buildProductFixture();
  try {
    mkdirSync(join(fx.members.alpha, ".kbindex"), { recursive: true });
    const path = join(fx.root, ".product", "members.json");
    writeFileSync(path, "{ torn");
    const t0 = process.hrtime.bigint();
    const { lines } = gateVerdict(fx.members.alpha);
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    assert.deepEqual(lines, []);
    assert.ok(ms < 25, `the gate took ${ms.toFixed(1)} ms — over the 25 ms budget`);
    const rebuilt = JSON.parse(readFileSync(path, "utf8"));
    assert.equal(rebuilt.schema, 1);
  } finally {
    fx.cleanup();
  }
});

test("findMember: the exact directory wins over a case-insensitive neighbour", () => {
  const members = [
    { name: "Alpha", absPath: "/p/Alpha" },
    { name: "alpha", absPath: "/p/alpha" },
  ];
  assert.equal(findMember(members, ["/p/alpha"]).name, "alpha");
  assert.equal(findMember(members, ["/p/Alpha/src"]).name, "Alpha");
  // no exact match — the case-insensitive pass is the Windows/macOS fallback
  assert.equal(findMember(members, ["/P/ALPHA"]).name, "Alpha");
  assert.equal(findMember(members, ["/elsewhere"]), null);
  assert.equal(findMember(members, []), null);
  assert.equal(findMember(members, [null, undefined]), null);
});

test("findMember: the session cwd counts, and the most specific member wins", () => {
  const members = [
    { name: "app", absPath: "/p" },
    { name: "docs", absPath: "/p/docs" },
  ];
  // the project dir is the git root (the app member), the session sits in the docs member
  assert.equal(findMember(members, ["/p", "/p/docs"]).name, "docs");
  assert.equal(findMember(members, ["/p/docs"]).name, "docs");
  assert.equal(findMember(members, ["/p"]).name, "app");
});
