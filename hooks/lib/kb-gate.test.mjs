/**
 * Tests for kb-gate.mjs — the Stop hook that keeps the index in sync with the disk.
 * Run: node --test hooks/lib/kb-gate.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { computeHash, writeIndex, writeLinkPass } from "../../skills/kb-index/scripts/lib/kb-fs.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const HOOK = join(HERE, "kb-gate.mjs");
const KB_CLI = join(HERE, "..", "..", "skills", "kb-index", "scripts", "kb.mjs");
const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

/** Temp project dir; files are created by path ("/"-separated keys). */
function project(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "kb-gate-"));
  dirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  return dir;
}

/** The index file in the shape the skill writes it. */
function indexFile(records) {
  return JSON.stringify({ schema: 1, records });
}

/** An index built from the real file stats, the way the skill does — so the
 *  stat gate can trust the records and only the digests need judging. */
function indexFromStats(dir, paths) {
  const records = paths.map((rel) => {
    const stat = statSync(join(dir, ...rel.split("/")));
    return { path: rel, hash: "x", bytes: stat.size, mtime: stat.mtimeMs };
  });
  writeIndex(dir, records, { config: "test" });
}

function requireIn(dir, patterns, exclude = []) {
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ digestRequired: patterns, exclude }));
}

const DIGEST_BODY = "# Point\n\n## Scope\nVehicles under 3.5 t only.";
const digestMd = (stamp) =>
  [
    "---",
    "digest:",
    '  - "Fact. [§Scope]"',
    ...(stamp ? [`digest-of: ${stamp}`] : []),
    "---",
    DIGEST_BODY,
  ].join("\n");

function runHook(payload, cwd) {
  return spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    cwd,
    env: { ...process.env, CLAUDE_PROJECT_DIR: cwd },
  });
}

test("hook: not Stop — silence", () => {
  const dir = project();
  const r = runHook({ hook_event_name: "PreToolUse", cwd: dir }, dir);
  assert.equal(r.status, 0);
  assert.equal(r.stderr, "");
});

test("hook: no index — silence, the project is untouched", () => {
  const dir = project({ "a.md": "# a" });
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0);
  assert.equal(r.stderr, "");
});

test("hook: stop_hook_active — does not block", () => {
  const dir = project({ "a.md": "# a", ".kbindex/index.json": indexFile([{ path: "a.md", hash: "x" }]) });
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: true }, dir);
  assert.equal(r.status, 0);
  assert.match(r.stderr, /already continuing/);
});

test("hook: index diverged from the disk — block with instructions", () => {
  const dir = project({ "a.md": "# a", ".kbindex/index.json": indexFile([{ path: "a.md", hash: "stale" }]) });
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /documentation index is stale/);
  assert.match(r.stderr, /kb\.mjs" build/);
  assert.match(r.stderr, /--project/);
});

test("hook: the index matches the disk — silence", () => {
  const hash = createHash("sha1").update("# a").digest("hex");
  const dir = project({ "a.md": "# a", ".kbindex/index.json": indexFile([{ path: "a.md", hash }]) });
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0);
});

// ---- the digest half of the Stop block ----

test("hook: no digestRequired — the stale-index message is byte-for-byte today's", () => {
  const dir = project({ "docs/a.md": "# a", ".kbindex/index.json": indexFile([{ path: "docs/a.md", hash: "stale" }]) });
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 2);
  assert.equal(
    r.stderr,
    `kb-index: documentation index is stale (changed: 1 (docs/a.md)). Rebuild it: node "${KB_CLI}" build --project "${dir}"\n`,
  );
});

test("hook: a stale digest under a fresh index — exit 2 with the digest sentence", () => {
  const dir = project({
    "docs/fresh.md": digestMd(computeHash(DIGEST_BODY)),
    "docs/stale.md": digestMd("0".repeat(40)),
  });
  requireIn(dir, ["docs/*.md"]);
  indexFromStats(dir, ["docs/fresh.md", "docs/stale.md"]); // fresh index — records predate the digest fields
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /kb-index: digests below the contract: 1/);
  assert.match(r.stderr, /^ {2}docs\/stale\.md — stale$/m);
  assert.match(r.stderr, /digest "<document>"/);
  assert.match(r.stderr, /then rebuild once/);
  assert.doesNotMatch(r.stderr, /documentation index is stale/);
});

test("hook: both stale — one message, the digest sentence before the rebuild command", () => {
  const dir = project({
    "docs/moved.md": "# a changed",
    "docs/stale.md": digestMd("0".repeat(40)),
  });
  // Only the stale digest is required — the moved document is outside the
  // contract, so the digest half carries exactly one name.
  requireIn(dir, ["docs/st*.md"]);
  writeIndex(dir, [{ path: "docs/moved.md", hash: "old", bytes: 1, mtime: 1 }], { config: "test" });
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 2);
  const indexAt = r.stderr.indexOf("documentation index is stale");
  const digestAt = r.stderr.indexOf("digests below the contract: 1");
  const rebuildAt = r.stderr.indexOf("then rebuild once");
  assert.ok(indexAt !== -1);
  assert.ok(digestAt !== -1);
  assert.ok(rebuildAt !== -1);
  assert.ok(digestAt < rebuildAt);
});

test("hook: all fresh — silence", () => {
  const dir = project({ "docs/a.md": digestMd(computeHash(DIGEST_BODY)) });
  requireIn(dir, ["docs/*.md"]);
  indexFromStats(dir, ["docs/a.md"]);
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0);
  assert.equal(r.stderr, "");
});

test("hook: a non-base branch — a stale index does not block, and nothing is said", () => {
  const dir = project({ "a.md": "# a", ".kbindex/index.json": indexFile([{ path: "a.md", hash: "stale" }]) });
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["checkout", "-q", "-b", "feat/x"], { cwd: dir });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main"] }));
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0);
  assert.equal(r.stderr, "");
});

test("hook: a base branch — the same stale index blocks", () => {
  const dir = project({ "a.md": "# a", ".kbindex/index.json": indexFile([{ path: "a.md", hash: "stale" }]) });
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["checkout", "-q", "-b", "main"], { cwd: dir });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main"] }));
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /documentation index is stale/);
});

test("hook: a required document that is excluded — blocked", () => {
  const dir = project({ "docs/source-briefs/b.md": "# B\n" });
  requireIn(dir, ["**/source-briefs/**"], ["**/source-briefs/**"]);
  indexFromStats(dir, ["docs/source-briefs/b.md"]);
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /digests below the contract: 1/);
  assert.match(r.stderr, /^ {2}docs\/source-briefs\/b\.md — excluded$/m);
});

// ---- the third half: an incomplete link pass on base branches ----


test("hook: linkPass enforce with an incomplete ledger blocks and names the pass command", () => {
  const body = "## S\npallet dock\n";
  const dir = project({ "docs/a.md": `---\nid: A-1\n---\n\n${body}`, "docs/b.md": `---\nid: B-1\n---\n\n${body}2` });
  indexFromStats(dir, ["docs/a.md", "docs/b.md"]);
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ linkPass: "enforce" }));
  const records = JSON.parse(readFileSync(join(dir, ".kbindex", "index.json"), "utf8")).records;
  writeLinkPass(dir, [{ path: "docs/a.md", hash: records[0].hash, proposals: [] }]);
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /link pass incomplete: 1 .*1 unprocessed/);
  assert.match(r.stderr, /node ".*kb\.mjs" pass --project/);
});

test("hook: linkPass report or absent — silence; a complete ledger — silence", () => {
  const body = "## S\npallet dock\n";
  const dir = project({ "docs/a.md": `---\nid: A-1\n---\n\n${body}` });
  indexFromStats(dir, ["docs/a.md"]);
  // no ledger, linkPass absent — silence
  let r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0);
  assert.equal(r.stderr, "");
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ linkPass: "enforce" }));
  r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0); // no ledger — silence
  const record = JSON.parse(readFileSync(join(dir, ".kbindex", "index.json"), "utf8")).records[0];
  writeLinkPass(dir, [{ path: "docs/a.md", hash: record.hash, proposals: ["docs/x.md"] }]);
  r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0); // pending never blocks
});

test("hook: the block carries every half in one message, the link pass last", () => {
  const dir = project({ "docs/a.md": digestMd("wrong"), "docs/b.md": "# b\n" });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ digestRequired: ["docs/a.md"], linkPass: "enforce" }));
  indexFromStats(dir, ["docs/a.md", "docs/b.md"]);
  const records = JSON.parse(readFileSync(join(dir, ".kbindex", "index.json"), "utf8")).records;
  writeLinkPass(dir, [{ path: "docs/a.md", hash: records[0].hash, proposals: [] }]);
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /digests below the contract: 1/);
  assert.match(r.stderr, /link pass incomplete/);
  assert.ok(r.stderr.indexOf("digests below the contract") < r.stderr.indexOf("link pass incomplete"));
});

test("hook: a stale index keeps the link-pass half silent (verdict unknown)", () => {
  const dir = project({ "docs/a.md": "# a\n" });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ linkPass: "enforce" }));
  indexFromStats(dir, ["docs/a.md"]);
  writeLinkPass(dir, []);
  writeFileSync(join(dir, "docs", "a.md"), "# a\n\nedited\n");
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /documentation index is stale/);
  assert.doesNotMatch(r.stderr, /link pass incomplete/);
});

test("hook: a non-base branch keeps the link-pass half silent", () => {
  const dir = project({ "docs/a.md": "# a\n" });
  indexFromStats(dir, ["docs/a.md"]);
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["checkout", "-q", "-b", "feat/x"], { cwd: dir });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main"], linkPass: "enforce" }));
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0);
  assert.equal(r.stderr, "");
});
