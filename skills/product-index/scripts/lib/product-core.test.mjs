import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  loadProductManifest,
  resolveMembers,
  walkUp,
  worktreeAt,
} from "./product-core.mjs";
import { buildProductFixture } from "./product-fixture.mjs";

/** A raw manifest written into a fresh temp root — the negative cases do not
 *  need the full fixture. Returns the manifest path and the eraser. */
function rawManifest(body) {
  const root = mkdtempSync(join(tmpdir(), "product-manifest-"));
  mkdirSync(join(root, ".product"), { recursive: true });
  const manifestPath = join(root, ".product", "product.json");
  writeFileSync(manifestPath, typeof body === "string" ? body : JSON.stringify(body));
  return { root, manifestPath, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

test("walkUp finds the manifest from a nested member directory", () => {
  const fx = buildProductFixture();
  try {
    assert.equal(walkUp(join(fx.members.alpha, "src")), fx.root);
    assert.equal(walkUp(fx.root), fx.root);
  } finally {
    fx.cleanup();
  }
});

test("walkUp returns null with no product above", () => {
  const dir = mkdtempSync(join(tmpdir(), "no-product-"));
  try {
    assert.equal(walkUp(dir), null);
    assert.equal(walkUp(join(dir, "deeper", "still")), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("worktreeAt tells a .git file from a .git directory", () => {
  const fx = buildProductFixture();
  try {
    assert.equal(worktreeAt(fx.worktreeDir), true);
    assert.equal(worktreeAt(fx.members.alpha), false);
    assert.equal(worktreeAt(fx.members.notes), false);
    assert.equal(worktreeAt(join(fx.root, "does-not-exist")), false);
  } finally {
    fx.cleanup();
  }
});

test("loadProductManifest normalizes the declaration", () => {
  const fx = buildProductFixture();
  try {
    const m = loadProductManifest(fx.manifestPath);
    assert.equal(m.root, fx.root);
    assert.equal(m.product, "fixture");
    assert.equal(m.members.length, 3);
    assert.deepEqual(m.members[0].excludes, []);
    assert.deepEqual(m.excludes, []);
    assert.deepEqual(m.docs, ["*.md"]);
    const resolved = resolveMembers(m);
    assert.equal(resolved[0].absPath, join(fx.root, "alpha"));
  } finally {
    fx.cleanup();
  }
});

test("an absolute member path is rejected", () => {
  const { manifestPath, cleanup } = rawManifest({
    schema: 1, product: "x",
    members: [{ name: "a", path: "C:/elsewhere/a", kind: "repo" }],
  });
  try {
    assert.throws(() => loadProductManifest(manifestPath), /absolute paths are rejected/);
  } finally {
    cleanup();
  }
});

test("a `..` member path is rejected", () => {
  const { manifestPath, cleanup } = rawManifest({
    schema: 1, product: "x",
    members: [{ name: "a", path: "../outside", kind: "repo" }],
  });
  try {
    assert.throws(() => loadProductManifest(manifestPath), /\.\./);
  } finally {
    cleanup();
  }
});

test("duplicate member names are rejected", () => {
  const { manifestPath, cleanup } = rawManifest({
    schema: 1, product: "x",
    members: [
      { name: "a", path: "a", kind: "repo" },
      { name: "a", path: "b", kind: "docs" },
    ],
  });
  try {
    assert.throws(() => loadProductManifest(manifestPath), /duplicate member name/);
  } finally {
    cleanup();
  }
});

test("an unknown kind is rejected", () => {
  const { manifestPath, cleanup } = rawManifest({
    schema: 1, product: "x",
    members: [{ name: "a", path: "a", kind: "experiment" }],
  });
  try {
    assert.throws(() => loadProductManifest(manifestPath), /kind must be/);
  } finally {
    cleanup();
  }
});

test("a higher schema is refused loudly with the number", () => {
  const { manifestPath, cleanup } = rawManifest({
    schema: 2, product: "x",
    members: [{ name: "a", path: "a", kind: "repo" }],
  });
  try {
    assert.throws(() => loadProductManifest(manifestPath), /schema 2 is not supported/);
  } finally {
    cleanup();
  }
});

test("corrupt JSON is an error naming the file", () => {
  const { manifestPath, cleanup } = rawManifest("{ schema: 1, broken");
  try {
    assert.throws(() => loadProductManifest(manifestPath), /corrupt/);
  } finally {
    cleanup();
  }
});

test("a worktree member is refused with a named reason", () => {
  const fx = buildProductFixture();
  try {
    const body = {
      schema: 1, product: "fixture",
      members: [{ name: "wt", path: "wt-alpha-verify", kind: "repo" }],
    };
    const manifestPath = join(fx.root, ".product", "product.json");
    const original = JSON.parse(readFileSync(manifestPath, "utf8"));
    writeFileSync(manifestPath, JSON.stringify(body));
    assert.throws(() => loadProductManifest(manifestPath), /worktree \(\.git is a file\)/);
    writeFileSync(manifestPath, JSON.stringify(original));
  } finally {
    fx.cleanup();
  }
});
