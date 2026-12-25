/**
 * Tests for agents-block-core.mjs, the agents-block-reminder.mjs SessionStart adapter
 * and the managed-block.mjs CLI (report/apply) — over temp directories, no git needed.
 * Run: node --test hooks/lib/agents-block-reminder.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { agentsBlockReminder } from "./agents-block-core.mjs";
import { BLOCK_END, BLOCK_START, renderManagedBlock } from "./managed-block.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const HOOK = join(HERE, "agents-block-reminder.mjs");
const CLI = join(HERE, "managed-block.mjs");
const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

const OWNER = "# Project\n\nThe owner wrote this.\n";

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), "agents-block-"));
  dirs.push(dir);
  return dir;
}

function runHook(payload, cwd) {
  return spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    cwd,
    env: { ...process.env, CLAUDE_PROJECT_DIR: cwd },
  });
}

function runCli(args, cwd) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", cwd });
}

test("core: no AGENTS.md — silence", () => {
  assert.equal(agentsBlockReminder(tempDir()), null);
});

test("core: a fresh block — silence", () => {
  const dir = tempDir();
  writeFileSync(join(dir, "AGENTS.md"), OWNER + "\n" + renderManagedBlock() + "\n");
  assert.equal(agentsBlockReminder(dir), null);
});

test("core: no region — the absent line names the plugin-anchored apply command and the owner's consent", () => {
  const dir = tempDir();
  writeFileSync(join(dir, "AGENTS.md"), OWNER);
  const line = agentsBlockReminder(dir);
  const anchored = CLI.replace(/\\/g, "/");
  assert.match(line, /no managed block/);
  assert.ok(line.includes('"' + anchored + '" apply AGENTS.md'));
  assert.doesNotMatch(line, /"node hooks\//);
  assert.match(line, /repository owner/);
  assert.doesNotMatch(line, /with your consent/);
});

test("core: a different region — the stale line, a report command, never a fix", () => {
  const dir = tempDir();
  const stale = renderManagedBlock(["## specialist", "", "- an older block"]);
  writeFileSync(join(dir, "AGENTS.md"), OWNER + "\n" + stale + "\n");
  const line = agentsBlockReminder(dir);
  const anchored = CLI.replace(/\\/g, "/");
  assert.match(line, /stale/);
  assert.ok(line.includes('"' + anchored + '" report AGENTS.md'));
  assert.match(line, /repository owner/);
});

test("core: unbalanced markers read as stale, not absent", () => {
  const dir = tempDir();
  writeFileSync(join(dir, "AGENTS.md"), OWNER + "\n" + BLOCK_START + "\n- stray\n");
  assert.match(agentsBlockReminder(dir), /stale/);
  assert.ok(!agentsBlockReminder(dir).includes(BLOCK_END));
});

test("hook: no AGENTS.md — silence, exit 0", () => {
  const dir = tempDir();
  const r = runHook({ cwd: dir }, dir);
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "");
});

test("hook: absent block — exactly one reminder line", () => {
  const dir = tempDir();
  writeFileSync(join(dir, "AGENTS.md"), OWNER);
  const r = runHook({ cwd: dir }, dir);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /no managed block/);
  assert.equal(r.stdout.split("\n").filter(Boolean).length, 1);
});

test("hook: fresh block — silence", () => {
  const dir = tempDir();
  writeFileSync(join(dir, "AGENTS.md"), OWNER + "\n" + renderManagedBlock() + "\n");
  const r = runHook({ cwd: dir }, dir);
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "");
});

test("cli report: a missing file — no file, exit 0", () => {
  const dir = tempDir();
  const r = runCli(["report", "AGENTS.md"], dir);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /no file/);
});

test("cli report: absent and fresh states", () => {
  const dir = tempDir();
  writeFileSync(join(dir, "AGENTS.md"), OWNER);
  assert.match(runCli(["report", "AGENTS.md"], dir).stdout, /absent/);
  writeFileSync(join(dir, "AGENTS.md"), OWNER + "\n" + renderManagedBlock() + "\n");
  assert.match(runCli(["report", "AGENTS.md"], dir).stdout, /fresh/);
});

test("cli apply: appends to an owner file, a second apply changes nothing", () => {
  const dir = tempDir();
  const file = join(dir, "AGENTS.md");
  writeFileSync(file, OWNER);
  const first = runCli(["apply", "AGENTS.md"], dir);
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /appended/);
  const text = readFileSync(file, "utf8");
  assert.ok(text.startsWith(OWNER));
  assert.ok(text.includes(BLOCK_START));
  const second = runCli(["apply", "AGENTS.md"], dir);
  assert.match(second.stdout, /unchanged/);
  assert.equal(readFileSync(file, "utf8"), text);
});

test("cli apply: a missing file is created with the block", () => {
  const dir = tempDir();
  const r = runCli(["apply", "AGENTS.md"], dir);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /created/);
  assert.ok(readFileSync(join(dir, "AGENTS.md"), "utf8").includes(BLOCK_START));
});

test("cli apply: unbalanced markers are refused, exit 1, the file stays byte-identical", () => {
  const dir = tempDir();
  const file = join(dir, "AGENTS.md");
  const broken = OWNER + "\n" + BLOCK_START + "\n- stray\n";
  writeFileSync(file, broken);
  const r = runCli(["apply", "AGENTS.md"], dir);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /refused/);
  assert.equal(readFileSync(file, "utf8"), broken);
});

test("cli apply: a hand-written rule is an overlap — nothing is written", () => {
  const dir = tempDir();
  const file = join(dir, "AGENTS.md");
  const own = "# Project\n\nRead the ## Related block and run kb.mjs related <path>.\n";
  writeFileSync(file, own);
  const r = runCli(["apply", "AGENTS.md"], dir);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /overlap/);
  assert.equal(readFileSync(file, "utf8"), own);
});

test("cli: an unknown command — a usage error, not a stack trace", () => {
  const r = runCli(["rebuild"], tempDir());
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Usage/);
});

test("core: own-words relation guidance is an overlap — never 'the rule is not loaded'", () => {
  const dir = tempDir();
  writeFileSync(
    join(dir, "AGENTS.md"),
    "# Project\n\nEvery document records its relations as typed edges with a one-line reason.\n",
  );
  const line = agentsBlockReminder(dir);
  const anchored = CLI.replace(/\\/g, "/");
  assert.match(line, /overlap/);
  assert.doesNotMatch(line, /not loaded/);
  assert.ok(line.includes('"' + anchored + '" report AGENTS.md'));
});

test("core: repeated or out-of-order markers are routed to the command that explains them", () => {
  const dir = tempDir();
  writeFileSync(join(dir, "AGENTS.md"), OWNER + "\n" + BLOCK_START + "\n- stray\n");
  const line = agentsBlockReminder(dir);
  const anchored = CLI.replace(/\\/g, "/");
  assert.match(line, /repeated or out of order/);
  assert.ok(line.includes('"' + anchored + '" apply AGENTS.md'));
  assert.match(line, /refuses/);
});
