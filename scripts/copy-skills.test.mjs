/**
 * Tests for scripts/copy-skills.sh — role selection, unknown-role error and the
 * no-overwrite prompt on non-tty stdin. The real script is copied into a temp
 * layout with a stub scripts/roles.mjs and a fake skills/ tree, then run with
 * bash against a temp target; no mocks and no source-text assertions.
 * Run: node --test scripts/copy-skills.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("./copy-skills.sh", import.meta.url));
const dirs = [];

process.on("exit", () => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

function makeLayout() {
  const root = mkdtempSync(join(tmpdir(), "copy-skills-repo-"));
  dirs.push(root);
  const scriptDir = join(root, "scripts");
  mkdirSync(scriptDir, { recursive: true });
  writeFileSync(join(scriptDir, "copy-skills.sh"), readFileSync(SCRIPT, "utf8"));
  writeFileSync(
    join(scriptDir, "roles.mjs"),
    [
      'const map = { analyst: ["alpha", "beta"], dev: ["gamma"] };',
      "const role = process.argv[2];",
      "if (!map[role]) { process.stdout.write(`usage: node scripts/roles.mjs <role>\\n  one of: ${Object.keys(map).join(\", \")}\\n`); process.exit(2); }",
      'process.stdout.write(map[role].join("\\n") + "\\n");',
      "",
    ].join("\n"),
  );
  for (const [name, content] of [
    ["alpha", "# Alpha new\n"],
    ["beta", "# Beta new\n"],
    ["gamma", "# Gamma new\n"],
  ]) {
    const dir = join(root, "skills", name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "SKILL.md"), content);
  }
  const home = join(root, "home");
  mkdirSync(home, { recursive: true });
  return { root, home };
}

function runCopy(layout, args, input = undefined) {
  return spawnSync("bash", ["scripts/copy-skills.sh", ...args], {
    cwd: layout.root,
    encoding: "utf8",
    windowsHide: true,
    env: { ...process.env, HOME: layout.home },
    ...(input !== undefined ? { input } : {}),
  });
}

test("copy-skills --role: copies only that role's skills", () => {
  const layout = makeLayout();
  const dest = join(layout.root, "dest");
  const r = runCopy(layout, [dest, "--role", "analyst"]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(join(dest, "alpha", "SKILL.md")), true);
  assert.equal(existsSync(join(dest, "beta", "SKILL.md")), true);
  assert.equal(existsSync(join(dest, "gamma")), false);
  assert.equal(readFileSync(join(dest, "alpha", "SKILL.md"), "utf8"), "# Alpha new\n");
});

test("copy-skills --role: an unknown role exits 1 with the unknown-role error", () => {
  const layout = makeLayout();
  const dest = join(layout.root, "dest");
  const r = runCopy(layout, [dest, "--role", "nope"]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /unknown role/);
  assert.equal(existsSync(dest), false);
});

test("copy-skills: a pre-existing skill is skipped, not overwritten, on EOF stdin", () => {
  const layout = makeLayout();
  const dest = join(layout.root, "dest");
  mkdirSync(join(dest, "alpha"), { recursive: true });
  writeFileSync(join(dest, "alpha", "SKILL.md"), "# Alpha old\n");
  const r = runCopy(layout, [dest, "--role", "analyst"], "");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /skipped: alpha/);
  assert.equal(readFileSync(join(dest, "alpha", "SKILL.md"), "utf8"), "# Alpha old\n");
  // the rest of the role still installs
  assert.equal(readFileSync(join(dest, "beta", "SKILL.md"), "utf8"), "# Beta new\n");
});
