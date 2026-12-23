/**
 * Tests for install-minimax.mjs — the local MiniMax Code plugin installer: package
 * assembly into a temp data dir, the MiniMax package rules (active manifest, portable
 * paths, limits, hooks ≤ 10 s), role packages and uninstall.
 * Run: node --test scripts/install-minimax.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  installMinimax,
  resolveMinimaxDataDir,
  uninstallMinimax,
} from "./install-minimax.mjs";
import { pluginSkills } from "./roles.mjs";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const dirs = [];
process.on("exit", () => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});
function tempDataDir() {
  const dir = mkdtempSync(join(tmpdir(), "minimax-install-"));
  dirs.push(dir);
  return dir;
}

function walk(root, base = "") {
  const out = { files: [], entries: 0, bytes: 0 };
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    out.entries++;
    const rel = base ? `${base}/${entry.name}` : entry.name;
    const abs = join(root, entry.name);
    if (entry.isDirectory()) {
      const sub = walk(abs, rel);
      out.files.push(...sub.files);
      out.entries += sub.entries;
      out.bytes += sub.bytes;
    } else {
      out.files.push(rel);
      out.bytes += statSync(abs).size;
    }
  }
  return out;
}

test("resolveMinimaxDataDir: flag precedence MINIMAX_DATA_DIR > MAVIS_DATA_DIR > ~/.minimax", () => {
  const home = join(tmpdir(), "fake-home");
  assert.equal(resolveMinimaxDataDir({}, home), join(home, ".minimax"));
  assert.equal(resolveMinimaxDataDir({ MAVIS_DATA_DIR: "C:/fallback" }, home), resolve("C:/fallback"));
  assert.equal(
    resolveMinimaxDataDir({ MINIMAX_DATA_DIR: "C:/primary", MAVIS_DATA_DIR: "C:/fallback" }, home),
    resolve("C:/primary"),
  );
});

test("install bundle: a clean native MiniMax package lands at <data-dir>/plugins/specialist", () => {
  const dataDir = tempDataDir();
  const result = installMinimax({ dataDir });
  assert.equal(result.name, "specialist");
  assert.equal(result.target, join(dataDir, "plugins", "specialist"));
  const root = result.target;
  const manifest = JSON.parse(readFileSync(join(root, ".minimax-plugin", "plugin.json"), "utf8"));
  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8"));
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.name, "specialist");
  assert.equal(manifest.version, pkg.version);
  assert.equal(manifest.category, "Code");
  assert.deepEqual(manifest.apps, []);
  assert.deepEqual(manifest.mcpServers, []);
  assert.deepEqual(manifest.hooks, ["hooks/hooks-minimax.json"]);
  assert.equal(manifest.icon, "icon.png");
  assert.equal(manifest.darkIcon, "icon-dark.png");

  // The MiniMax manifest must be the ACTIVE one on MiniMax Code: no root plugin.json
  // (Agent Plugins V1 wins over every vendor format), no .claude-plugin, no .zcode-plugin.
  assert.equal(existsSync(join(root, "plugin.json")), false, "no root Agent Plugins manifest");
  assert.equal(existsSync(join(root, ".claude-plugin")), false);
  assert.equal(existsSync(join(root, ".zcode-plugin")), false);
  for (const icon of ["icon.png", "icon-dark.png"]) {
    assert.ok(statSync(join(root, icon)).size > 0, `${icon} copied`);
  }

  // Every declared path exists; every skill on disk is declared.
  for (const rel of manifest.skills) {
    assert.ok(existsSync(join(root, ...rel.split("/"))), `skill exists: ${rel}`);
  }
  const skillDirs = readdirSync(join(root, "skills"), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => `skills/${d.name}/SKILL.md`)
    .sort();
  assert.deepEqual(manifest.skills, skillDirs);
  assert.ok(manifest.skills.length >= 35, "the consolidated bundle ships");

  // Hook registration + bridge + shared cores + role map.
  const hooks = JSON.parse(readFileSync(join(root, "hooks", "hooks-minimax.json"), "utf8"));
  for (const groups of Object.values(hooks.hooks)) {
    for (const group of groups) {
      for (const handler of group.hooks) {
        assert.ok(Number.isInteger(handler.timeout) && handler.timeout >= 1 && handler.timeout <= 10);
        const m = handler.command.match(/^node "\$\{PLUGIN_ROOT\}\/(hooks\/lib\/[a-z0-9-]+\.mjs)"$/);
        assert.ok(m, `command shape: ${handler.command}`);
        assert.ok(existsSync(join(root, ...m[1].split("/"))), `adapter copied: ${m[1]}`);
      }
    }
  }
  assert.ok(existsSync(join(root, "hooks", "lib", "minimax-kit.mjs")));
  assert.ok(existsSync(join(root, "scripts", "roles.mjs")));

  // Package rules: no test twins, portable ASCII paths, MiniMax entry/file/size limits.
  const tree = walk(root);
  assert.ok(tree.files.every((f) => !f.endsWith(".test.mjs")), "no test twins in the package");
  for (const rel of tree.files) {
    for (const segment of rel.split("/")) {
      assert.match(segment, /^[A-Za-z0-9._-]+$/, `portable path segment: ${rel}`);
    }
  }
  assert.equal(tree.files.length, result.files.length, "reported file count matches the tree");
  assert.ok(tree.files.length <= 1024, `files ${tree.files.length} within the 1024 limit`);
  assert.ok(tree.entries <= 2048, `entries ${tree.entries} within the 2048 limit`);
  assert.ok(tree.bytes <= 64 * 1024 * 1024, "total size within 64 MiB");

  // No staging leftovers next to the plugin.
  const leftovers = readdirSync(dataDir).filter((n) => n.startsWith(".minimax-install-") || n.startsWith(".minimax-previous-"));
  assert.deepEqual(leftovers, []);
});

test("install is idempotent: reinstalling replaces the previous package without leftovers", () => {
  const dataDir = tempDataDir();
  installMinimax({ dataDir });
  const again = installMinimax({ dataDir });
  assert.ok(existsSync(join(again.target, ".minimax-plugin", "plugin.json")));
  const plugins = readdirSync(join(dataDir, "plugins"));
  assert.deepEqual(plugins, ["specialist"]);
  const leftovers = readdirSync(dataDir).filter((n) => n.startsWith(".minimax-"));
  assert.deepEqual(leftovers, []);
});

test("install --role qa: a skills-only role plugin specialist-qa with the role's skills and no hooks", () => {
  const dataDir = tempDataDir();
  const result = installMinimax({ dataDir, role: "qa" });
  assert.equal(result.name, "specialist-qa");
  const root = result.target;
  const manifest = JSON.parse(readFileSync(join(root, ".minimax-plugin", "plugin.json"), "utf8"));
  assert.equal(manifest.name, "specialist-qa");
  assert.equal(manifest.hooks, undefined);
  assert.equal(existsSync(join(root, "hooks")), false);
  const expected = [...pluginSkills("qa")].sort().map((n) => `skills/${n}/SKILL.md`);
  assert.deepEqual([...manifest.skills].sort(), expected);
  for (const rel of manifest.skills) assert.ok(existsSync(join(root, ...rel.split("/"))), rel);
});

test("uninstall removes the package and reports whether it existed", () => {
  const dataDir = tempDataDir();
  installMinimax({ dataDir });
  const removed = uninstallMinimax({ dataDir });
  assert.equal(removed.existed, true);
  assert.equal(existsSync(removed.target), false);
  const again = uninstallMinimax({ dataDir });
  assert.equal(again.existed, false);
});

test("unknown role is refused before anything is written", () => {
  const dataDir = tempDataDir();
  assert.throws(() => installMinimax({ dataDir, role: "nobody" }), /unknown role/);
  assert.deepEqual(readdirSync(dataDir), []);
});
