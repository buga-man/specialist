/**
 * Tests for kb-gate-minimax.mjs — the MiniMax Code Stop adapter. It normalizes the
 * MiniMax payload and delegates to the Claude adapter (minimax-kit.mjs), so the one
 * verdict and the one message are the shared core's; silence stays silence.
 * Run: node --test hooks/lib/kb-gate-minimax.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { writeIndex, writeLinkPass } from "../../skills/kb-index/scripts/lib/kb-fs.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const HOOK = join(HERE, "kb-gate-minimax.mjs");
const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

function project(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "kb-gate-minimax-"));
  dirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, ...rel.split("/"));
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  return dir;
}

function indexFromStats(dir, paths) {
  const records = paths.map((rel) => {
    const stat = statSync(join(dir, ...rel.split("/")));
    return { path: rel, hash: "x", bytes: stat.size, mtime: stat.mtimeMs };
  });
  writeIndex(dir, records, { config: "test" });
}

const { CLAUDE_PROJECT_DIR, ...REST_ENV } = process.env;

function runHook(payload, cwd) {
  return spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    cwd,
    env: { ...REST_ENV, CLAUDE_PROJECT_DIR: "" },
  });
}

test("minimax hook: a stale index blocks with the shared message on stderr", () => {
  const dir = project({ "docs/a.md": "# a\n" });
  indexFromStats(dir, ["docs/a.md"]);
  writeFileSync(join(dir, "docs", "a.md"), "# a\n\nedited\n");
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /documentation index is stale/);
});

test("minimax hook: linkPass enforce with an incomplete ledger blocks like the Claude gate", () => {
  const dir = project({ "docs/a.md": "---\nid: A-1\n---\n\n## S\npallet dock\n" });
  indexFromStats(dir, ["docs/a.md"]);
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ linkPass: "enforce" }));
  const record = JSON.parse(readFileSync(join(dir, ".kbindex", "index.json"), "utf8")).records[0];
  writeLinkPass(dir, []); // the ledger exists but misses the document
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /link pass incomplete: 1 .*1 unprocessed/);
  assert.match(r.stderr, /node ".*kb\.mjs" pass --project/);
  writeLinkPass(dir, [{ path: "docs/a.md", hash: record.hash, proposals: [] }]);
  const clean = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(clean.status, 0);
  assert.equal(clean.stderr, "");
});

test("minimax hook: linkPass report, no ledger and stop_hook_active are silent", () => {
  const dir = project({ "docs/a.md": "---\nid: A-1\n---\n\n## S\npallet dock\n" });
  indexFromStats(dir, ["docs/a.md"]);
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ linkPass: "enforce" }));
  let r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: true }, dir);
  assert.equal(r.status, 0);
  r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0); // no ledger — silence
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ linkPass: "report" }));
  r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0);
});

test("minimax hook: a non-base branch keeps the link-pass half silent", () => {
  const dir = project({ "docs/a.md": "---\nid: A-1\n---\n\n## S\npallet dock\n" });
  indexFromStats(dir, ["docs/a.md"]);
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["checkout", "-q", "-b", "feat/x"], { cwd: dir });
  writeFileSync(join(dir, ".kbindex.json"), JSON.stringify({ baseBranches: ["main"], linkPass: "enforce" }));
  const r = runHook({ hook_event_name: "Stop", cwd: dir, stop_hook_active: false }, dir);
  assert.equal(r.status, 0);
  assert.equal(r.stderr, "");
});
