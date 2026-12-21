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

/** The temp dirs this file created, cleaned once when the process exits. One registry
 *  and ONE exit listener — a listener per project() call would pile up (the file
 *  creates one per test) and trip node's MaxListeners warning, which is noise the
 *  reader has to learn to ignore. */
const tempDirs = [];
process.on("exit", () => {
  for (const dir of tempDirs) {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
  }
});

/** A temp project dir, registered for the cleanup above. */
function tempProject(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function run(args, opts = {}) {
  return spawnSync(process.execPath, [CLI, ...args], {
    encoding: "utf8",
    windowsHide: true,
    cwd: opts.cwd,
  });
}

function project() {
  const dir = tempProject("codemap-cli-");
  mkdirSync(join(dir, "lib"), { recursive: true });
  writeFileSync(join(dir, "lib", "util.mjs"), "export function helper(x) { return x; }\nexport const arrow = () => 1;\n");
  writeFileSync(join(dir, "app.mjs"), 'import { helper } from "./lib/util.mjs";\nfunction run() {\n  return helper(1);\n}\nrun();\n');
  writeFileSync(join(dir, "orphan.mjs"), "export const lonely = 1;\n");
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

function polyglotProject() {
  const dir = tempProject("codemap-cli-py-rs-");
  mkdirSync(join(dir, "pkg"), { recursive: true });
  mkdirSync(join(dir, "rs_src"), { recursive: true });
  writeFileSync(join(dir, "pkg", "core.py"), "def ядро(x):\n    return x\n");
  writeFileSync(join(dir, "pkg", "app.py"), "from .core import ядро\n\ndef run():\n    return ядро(1)\n");
  writeFileSync(join(dir, "rs_src", "lib.rs"), "mod util;\npub fn boot() -> u32 { 0 }\n");
  writeFileSync(join(dir, "rs_src", "util.rs"), "use crate::boot;\npub fn util_fn() -> u32 { boot() }\n");
  return dir;
}

test("a python file walks the reverse closure like any other", () => {
  const dir = polyglotProject();
  const res = run(["impact", "pkg/core.py"], { cwd: dir });
  assert.equal(res.status, 0);
  assert.match(res.stdout, /depth 1: pkg\/app\.py \(via: ядро\)/);
  const callers = run(["callers", "ядро"], { cwd: dir });
  assert.equal(callers.status, 0);
  assert.match(callers.stdout, /pkg\/core\.py:1 \(function, exported\)/);
  assert.match(callers.stdout, /pkg\/app\.py:4 from run/);
});

test("a rust crate: mod edges, crate:: resolution and the idiomatic cycle", () => {
  const dir = polyglotProject();
  const res = run(["impact", "rs_src/lib.rs"], { cwd: dir });
  assert.equal(res.status, 0);
  assert.match(res.stdout, /depth 1: rs_src\/util\.rs/);
  const callers = run(["callers", "boot"], { cwd: dir });
  assert.equal(callers.status, 0);
  assert.match(callers.stdout, /rs_src\/util\.rs:2 from util_fn/);
  const cycles = run(["cycles"], { cwd: dir });
  assert.match(cycles.stdout, /rs_src\/lib\.rs -> rs_src\/util\.rs -> rs_src\/lib\.rs/);
});

test("an unmapped extension is a runtime error with the mapped list", () => {
  const dir = polyglotProject();
  writeFileSync(join(dir, "notes.txt"), "hello\n");
  const res = run(["impact", "notes.txt"], { cwd: dir });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /not a mapped extension/);
});

test("a tree with no mapped files reports nothing to map", () => {
  const dir = tempProject("codemap-cli-empty-");
  writeFileSync(join(dir, "notes.txt"), "hello\n");
  const res = run(["build"], { cwd: dir });
  assert.equal(res.status, 0);
  assert.match(res.stdout, /no mapped files found/);
});
