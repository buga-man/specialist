/**
 * Tests for kb-gate-codex.mjs — the Codex Stop adapter over the shared verdicts.
 * The real hook is spawned over a temp repository (the pattern of kb-gate.test.mjs):
 * Codex reads the block decision from stdout JSON, so silence is an empty stdout.
 * Run: node --test hooks/lib/kb-gate-codex.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { computeHash, writeIndex, writeLinkPass } from "../../skills/kb-index/scripts/lib/kb-fs.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const HOOK = join(HERE, "kb-gate-codex.mjs");
const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

function project(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "kb-gate-codex-"));
  dirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  return dir;
}

/** An index built from the real file stats, so the stat gate trusts the records. */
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

// Codex has no CLAUDE_PROJECT_DIR; strip it so the adapter resolves the temp
// project through the payload cwd, not the outer host's environment.
const { CLAUDE_PROJECT_DIR, ...REST_ENV } = process.env;

function runHook(payload, cwd) {
  return spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    cwd,
    env: { ...REST_ENV, CLAUDE_PROJECT_DIR: "" },
  });
}

test("codex hook: a fresh index without digestRequired — silence", () => {
  const dir = project({ "docs/a.md": "# A\n" });
  indexFromStats(dir, ["docs/a.md"]);
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "");
});

test("codex hook: a stale index — the block JSON carries the index sentence", () => {
  const dir = project({ "docs/a.md": "# a", ".kbindex/index.json": JSON.stringify({ schema: 1, records: [{ path: "docs/a.md", hash: "stale" }] }) });
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0);
  const decision = JSON.parse(r.stdout);
  assert.equal(decision.decision, "block");
  assert.match(decision.reason, /documentation index is stale/);
  assert.match(decision.reason, /Rebuild it: node ".*kb\.mjs" build --project/);
  assert.doesNotMatch(decision.reason, /digests below the contract/);
});

test("codex hook: a stale digest under a fresh index — the block JSON carries the digest sentence", () => {
  const dir = project({
    "docs/fresh.md": digestMd(computeHash(DIGEST_BODY)),
    "docs/stale.md": digestMd("0".repeat(40)),
  });
  requireIn(dir, ["docs/*.md"]);
  indexFromStats(dir, ["docs/fresh.md", "docs/stale.md"]);
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  const decision = JSON.parse(r.stdout);
  assert.equal(decision.decision, "block");
  assert.match(decision.reason, /kb-index: digests below the contract: 1/);
  assert.match(decision.reason, /^ {2}docs\/stale\.md — stale$/m);
  assert.match(decision.reason, /digest "<document>"/);
  assert.match(decision.reason, /then rebuild once/);
  assert.doesNotMatch(decision.reason, /documentation index is stale/);
});

test("codex hook: a non-base branch — a stale index does not block, and nothing is said", () => {
  const dir = project({ "a.md": "# a", ".kbindex/index.json": JSON.stringify({ schema: 1, records: [{ path: "a.md", hash: "stale" }] }) });
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["checkout", "-q", "-b", "feat/x"], { cwd: dir });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main"] }));
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "");
});

test("codex hook: a base branch — the same stale index blocks", () => {
  const dir = project({ "a.md": "# a", ".kbindex/index.json": JSON.stringify({ schema: 1, records: [{ path: "a.md", hash: "stale" }] }) });
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["checkout", "-q", "-b", "main"], { cwd: dir });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main"] }));
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /"decision":"block"/);
});

test("codex hook: stop_hook_active — no block", () => {
  const dir = project({ "docs/a.md": "# a", ".kbindex/index.json": JSON.stringify({ schema: 1, records: [{ path: "docs/a.md", hash: "stale" }] }) });
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: true }, dir);
  assert.equal(r.status, 0);
  const context = JSON.parse(r.stdout);
  assert.match(context.hookSpecificOutput.additionalContext, /already continuing/);
});

// ---- the third half: an incomplete link pass on base branches ----

test("codex hook: linkPass enforce with an incomplete ledger blocks with the same message", () => {
  const dir = project({ "docs/a.md": "---\nid: A-1\n---\n\n## S\npallet dock\n", "docs/b.md": "---\nid: B-1\n---\n\n## S\npallet dock 2\n" });
  indexFromStats(dir, ["docs/a.md", "docs/b.md"]);
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ linkPass: "enforce" }));
  const records = JSON.parse(readFileSync(join(dir, ".kbindex", "index.json"), "utf8")).records;
  writeLinkPass(dir, [{ path: "docs/a.md", hash: records[0].hash, proposals: [] }]);
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  const decision = JSON.parse(r.stdout);
  assert.equal(decision.decision, "block");
  assert.match(decision.reason, /link pass incomplete: 1 .*1 unprocessed/);
  assert.match(decision.reason, /node ".*kb\.mjs" pass --project/);
});

test("codex hook: linkPass report, no ledger, a broken ledger and a non-base branch are silent", () => {
  const dir = project({ "docs/a.md": "---\nid: A-1\n---\n\n## S\npallet dock\n" });
  indexFromStats(dir, ["docs/a.md"]);
  let r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.stdout, ""); // linkPass absent
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ linkPass: "report" }));
  r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.stdout, "");
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ linkPass: "enforce" }));
  r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.stdout, ""); // no ledger
  writeFileSync(join(dir, ".kbindex", "link-pass.json"), "{broken");
  r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.stdout, ""); // broken ledger
  const record = JSON.parse(readFileSync(join(dir, ".kbindex", "index.json"), "utf8")).records[0];
  writeLinkPass(dir, [{ path: "docs/a.md", hash: record.hash, proposals: [] }]);
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["checkout", "-q", "-b", "feat/x"], { cwd: dir });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main"], linkPass: "enforce" }));
  r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.stdout, ""); // non-base branch
});
