/**
 * Tests for managed-block.mjs — the managed region of a repository's context file.
 * Run: node --test hooks/lib/managed-block.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BLOCK_END,
  BLOCK_START,
  CLAUDE_POINTER_LINES,
  applyManagedBlock,
  blockFor,
  blockState,
  hasMalformedMarkers,
  hasRelationsGuidance,
  renderManagedBlock,
} from "./managed-block.mjs";

const OWNER = "# Project\n\nThe owner wrote this.\n\n- a rule the plugin knows nothing about\n";
const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = join(HERE, "managed-block.mjs");
const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), "managed-block-"));
  dirs.push(dir);
  return dir;
}

function runCli(args, cwd) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", cwd });
}

test("block: an existing file is appended to and every existing byte survives", () => {
  const result = applyManagedBlock(OWNER);
  assert.equal(result.action, "appended");
  assert.ok(result.text.startsWith(OWNER));
  assert.ok(result.text.includes(BLOCK_START));
  assert.ok(result.text.includes("kb.mjs related <path>"));
  assert.equal(blockState(result.text), "fresh");
});

test("block: a second apply changes nothing; a different block replaces only the region", () => {
  const first = applyManagedBlock(OWNER);
  assert.equal(applyManagedBlock(first.text).action, "unchanged");
  const other = renderManagedBlock(["## specialist", "", "- another line"]);
  const replaced = applyManagedBlock(first.text, other);
  assert.equal(replaced.action, "replaced");
  assert.ok(replaced.text.startsWith(OWNER));
  assert.equal(blockState(replaced.text, other), "fresh");
  assert.equal(blockState(replaced.text), "stale");
});

test("block: a hand-written rule is an overlap, unbalanced markers are refused", () => {
  const own = "# Project\n\nRead the ## Related block and run kb.mjs related <path>.\n";
  const overlap = applyManagedBlock(own);
  assert.equal(overlap.action, "overlap");
  assert.equal(overlap.text, own);
  const broken = "# Project\n\n" + BLOCK_START + "\n- stray\n";
  const refused = applyManagedBlock(broken);
  assert.equal(refused.action, "refused");
  assert.equal(refused.text, broken);
  assert.equal(blockState("no region here"), "absent");
});

test("block: a CRLF checkout reads fresh, stays unchanged and keeps its line endings", () => {
  const crlfOwner = OWNER.replace(/\n/g, "\r\n");
  const appended = applyManagedBlock(crlfOwner);
  assert.equal(appended.action, "appended");
  assert.ok(appended.text.startsWith(crlfOwner));
  assert.ok(!/[^\r]\n/.test(appended.text)); // no bare LF inside the CRLF file
  assert.equal(blockState(appended.text), "fresh");
  assert.equal(applyManagedBlock(appended.text).action, "unchanged");
  const other = renderManagedBlock(["## specialist", "", "- another line"]);
  const replaced = applyManagedBlock(appended.text, other);
  assert.equal(replaced.action, "replaced");
  assert.ok(!/[^\r]\n/.test(replaced.text));
  assert.equal(blockState(replaced.text, other), "fresh");
  assert.equal(blockState(replaced.text), "stale");
});

test("block: repeated or out-of-order markers are refused and never read as absent", () => {
  const block = renderManagedBlock();
  const twiceStart = "# Project\n\n" + BLOCK_START + "\n" + block + "\n";
  const twiceEnd = "# Project\n\n" + block + "\n" + BLOCK_END + "\n";
  const reversed = "# Project\n\n" + BLOCK_END + "\n" + BLOCK_START + "\n";
  for (const text of [twiceStart, twiceEnd, reversed]) {
    assert.equal(applyManagedBlock(text).action, "refused");
    assert.notEqual(blockState(text), "absent");
    assert.equal(blockState(text), "stale");
  }
});
test("block: CLAUDE.md carries the one-line pointer, never a second copy of the full block", () => {
  const pointerBlock = renderManagedBlock(CLAUDE_POINTER_LINES);
  assert.equal(blockFor("CLAUDE.md"), pointerBlock);
  assert.equal(blockFor("/repo/CLAUDE.md"), pointerBlock);
  assert.equal(blockFor("AGENTS.md"), renderManagedBlock());
  assert.equal(CLAUDE_POINTER_LINES.length, 1);
  const result = applyManagedBlock(OWNER, blockFor("CLAUDE.md"));
  assert.equal(result.action, "appended");
  assert.ok(result.text.startsWith(OWNER));
  assert.ok(result.text.includes(CLAUDE_POINTER_LINES[0]));
  assert.ok(result.text.includes("AGENTS.md"));
  assert.ok(!result.text.includes("kb.mjs related <path>"));
  assert.equal(blockState(result.text, blockFor("CLAUDE.md")), "fresh");
  assert.equal(blockState(result.text), "stale");
});

test("cli: CLAUDE.md gets the pointer and report reads the pointer as fresh; a full block is stale", () => {
  const dir = tempDir();
  const file = join(dir, "CLAUDE.md");
  writeFileSync(file, OWNER);
  const applied = runCli(["apply", "CLAUDE.md"], dir);
  assert.equal(applied.status, 0, applied.stderr);
  assert.match(applied.stdout, /appended/);
  const text = readFileSync(file, "utf8");
  assert.ok(text.startsWith(OWNER));
  assert.ok(text.includes(CLAUDE_POINTER_LINES[0]));
  assert.ok(!text.includes("kb.mjs related <path>"));
  const report = runCli(["report", "CLAUDE.md"], dir);
  assert.equal(report.status, 0, report.stderr);
  assert.match(report.stdout, /fresh/);

  writeFileSync(file, OWNER + "\n" + renderManagedBlock() + "\n");
  const stale = runCli(["report", "CLAUDE.md"], dir);
  assert.equal(stale.status, 0, stale.stderr);
  assert.match(stale.stdout, /stale/);
});

test("cli: a symlink target is refused — nothing is written, the target stays unchanged", (t) => {
  const dir = tempDir();
  const target = join(dir, "target.md");
  writeFileSync(target, OWNER);
  const link = join(dir, "AGENTS.md");
  let made = false;
  try {
    symlinkSync(target, link, "file");
    made = true;
  } catch {
    // File symlinks need privilege on Windows; a directory junction proves the same guard.
    try {
      const targetDir = join(dir, "target-dir");
      mkdirSync(targetDir);
      symlinkSync(targetDir, link, "junction");
      made = true;
    } catch {
      made = false;
    }
  }
  if (!made) {
    t.skip("this host cannot create a symlink or junction without extra privilege");
    return;
  }
  const applied = runCli(["apply", "AGENTS.md"], dir);
  assert.equal(applied.status, 1);
  assert.match(applied.stderr, /refused/);
  assert.match(applied.stderr, /symlink/);
  assert.equal(readFileSync(target, "utf8"), OWNER);
  const report = runCli(["report", "AGENTS.md"], dir);
  assert.equal(report.status, 1);
  assert.match(report.stderr, /symlink/);
});

test("block: own-words relation guidance is an overlap; either single signal overlaps too", () => {
  const own = "# Project\n\nEvery document records its relations as typed edges with a one-line reason.\n";
  assert.equal(hasRelationsGuidance(own), true);
  const overlap = applyManagedBlock(own);
  assert.equal(overlap.action, "overlap");
  assert.equal(overlap.text, own);
  for (const text of ["# P\n\n## Related\n", "# P\n\nRun kb.mjs related <path>.\n"]) {
    assert.equal(applyManagedBlock(text).action, "overlap");
  }
  assert.equal(applyManagedBlock(OWNER).action, "appended");
});

test("block: the code-map line names change-impact's codemap, not a nonexistent skill", () => {
  const block = renderManagedBlock();
  assert.match(block, /`change-impact` skill's codemap/);
  assert.ok(!block.includes("the codemap skill"));
});

test("block: hasMalformedMarkers names unbalanced markers; a normal block is not malformed", () => {
  assert.equal(hasMalformedMarkers(BLOCK_START + "\n- stray\n"), true);
  assert.equal(hasMalformedMarkers(renderManagedBlock()), false);
  assert.equal(hasMalformedMarkers(OWNER), false);
});
