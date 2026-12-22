import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { buildProductFixture, fixtureCommit } from "./product-fixture.mjs";

test("the fixture materializes the product tree", () => {
  const fx = buildProductFixture();
  try {
    assert.equal(existsSync(fx.manifestPath), true);
    const manifest = JSON.parse(readFileSync(fx.manifestPath, "utf8"));
    assert.equal(manifest.schema, 1);
    assert.equal(manifest.product, "fixture");
    assert.equal(manifest.members.length, 3);
    // git members carry a real HEAD
    for (const name of ["alpha", "beta"]) {
      const head = readFileSync(join(fx.members[name], ".git", "HEAD"), "utf8");
      assert.match(head, /^ref: /);
    }
    // the worktree shape: .git is a file, not a directory
    assert.equal(statSync(join(fx.worktreeDir, ".git")).isFile(), true);
    assert.equal(existsSync(join(fx.junkDir, "scratch.md")), true);
    assert.equal(existsSync(join(fx.members.notes, "overview.md")), true);
  } finally {
    fx.cleanup();
  }
});

test("cleanup erases the tree", () => {
  const fx = buildProductFixture();
  const root = fx.root;
  fx.cleanup();
  assert.equal(existsSync(root), false);
});

test("fixture edge: fixtureCommit advances a member HEAD", () => {
  const fx = buildProductFixture();
  try {
    const head = () =>
      execFileSync("git", ["rev-parse", "HEAD"], { cwd: fx.members.alpha, encoding: "utf8" }).trim();
    const before = head();
    fixtureCommit(fx.members.alpha, "after fixture");
    assert.notEqual(head(), before);
  } finally {
    fx.cleanup();
  }
});
