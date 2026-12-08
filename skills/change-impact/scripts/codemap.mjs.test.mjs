/**
 * Black-box tests for the codemap CLI.
 * Run: node --test skills/change-impact/scripts/codemap.mjs.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const CLI = join(here, "codemap.mjs");

function run(args, opts = {}) {
  return spawnSync(process.execPath, [CLI, ...args], {
    encoding: "utf8",
    windowsHide: true,
    cwd: opts.cwd,
  });
}

function project() {
  const dir = mkdtempSync(join(tmpdir(), "codemap-cli-"));
  mkdirSync(join(dir, "lib"), { recursive: true });
  writeFileSync(join(dir, "lib", "util.mjs"), "export function helper(x) { return x; }\nexport const arrow = () => 1;\n");
  writeFileSync(join(dir, "app.mjs"), 'import { helper } from "./lib/util.mjs";\nfunction run() {\n  return helper(1);\n}\nrun();\n');
  writeFileSync(join(dir, "orphan.mjs"), "export const lonely = 1;\n");
  process.on("exit", () => {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
  });
  return dir;
}

test("bare invocation prints usage and exits 2", () => {
  const res = run([]);
  assert.equal(res.status, 2);
  assert.match(res.stdout, /usage:/);
});

test("--help with a command exits 0", () => {
  const res = run(["build", "--help"]);
  assert.equal(res.status, 0);
  assert.match(res.stdout, /usage:/);
});

test("an unknown flag is a usage error", () => {
  const res = run(["--wat"]);
  assert.equal(res.status, 2);
  assert.match(res.stderr, /unknown flag/);
});

test("impact without a path is a usage error", () => {
  const res = run(["impact"]);
  assert.equal(res.status, 2);
  assert.match(res.stderr, /needs a path/);
});

test("impact auto-builds and walks the reverse closure", () => {
  const dir = project();
  const res = run(["impact", "lib/util.mjs"], { cwd: dir });
  assert.equal(res.status, 0);
  assert.match(res.stdout, /impact of lib\/util\.mjs/);
  assert.match(res.stdout, /depth 0: lib\/util\.mjs/);
  assert.match(res.stdout, /depth 1: app\.mjs \(via: helper\)/);
  assert.equal(run(["status"], { cwd: dir }).status, 0);
  const json = JSON.parse(run(["impact", "lib/util.mjs", "--json"], { cwd: dir }).stdout);
  assert.equal(json.command, "impact");
  assert.equal(json.items.length, 2);
  assert.equal(json.rebuilt, false);
});

test("deps walks the forward closure", () => {
  const dir = project();
  const res = run(["deps", "app.mjs", "--json"], { cwd: dir });
  assert.equal(res.status, 0);
  const json = JSON.parse(res.stdout);
  assert.equal(json.command, "deps");
  const util = json.items.find((i) => i.path === "lib/util.mjs");
  assert.equal(util.depth, 1);
  assert.deepEqual(util.via, ["helper"]);
});

test("callers lists definitions and call sites", () => {
  const dir = project();
  const res = run(["callers", "helper"], { cwd: dir });
  assert.equal(res.status, 0);
  assert.match(res.stdout, /defined in:/);
  assert.match(res.stdout, /lib\/util\.mjs:1 \(function, exported\)/);
  assert.match(res.stdout, /app\.mjs:3 from run/);
  const top = run(["callers", "run"], { cwd: dir });
  assert.match(top.stdout, /app\.mjs:5 from \(module top level\)/);
});

test("an unknown symbol or path exits 1", () => {
  const dir = project();
  assert.equal(run(["callers", "nope"], { cwd: dir }).status, 1);
  assert.equal(run(["impact", "ghost.mjs"], { cwd: dir }).status, 1);
});

test("cycles are found on an auto-rebuilt map", () => {
  const dir = project();
  run(["build"], { cwd: dir });
  writeFileSync(join(dir, "c.mjs"), 'import { d } from "./d.mjs";\nexport const c = () => d();\n');
  writeFileSync(join(dir, "d.mjs"), 'import { c } from "./c.mjs";\nexport const d = () => c();\n');
  const res = run(["cycles"], { cwd: dir });
  assert.equal(res.status, 0);
  assert.match(res.stdout, /codemap cycles: 1/);
  assert.match(res.stdout, /c\.mjs -> d\.mjs -> c\.mjs/);
  const json = JSON.parse(run(["cycles", "--json"], { cwd: dir }).stdout);
  assert.deepEqual(json.cycles, [["c.mjs", "d.mjs"]]);
});

test("clean removes the map and status reports missing", () => {
  const dir = project();
  run(["build"], { cwd: dir });
  assert.equal(run(["clean"], { cwd: dir }).status, 0);
  const status = run(["status", "--json"], { cwd: dir });
  assert.equal(status.status, 0);
  assert.equal(JSON.parse(status.stdout).state, "missing");
});

test("--project works from another working directory", () => {
  const dir = project();
  const res = run(["impact", "lib/util.mjs", "--project", dir], { cwd: tmpdir() });
  assert.equal(res.status, 0);
  assert.match(res.stdout, /depth 1: app\.mjs/);
});
