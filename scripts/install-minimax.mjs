#!/usr/bin/env node
/**
 * install-minimax.mjs — installs the specialist plugin as a local MiniMax Code plugin.
 *
 * MiniMax Code discovers local plugins in <data-dir>/plugins/<name>/ (data-dir defaults
 * to ~/.minimax; MINIMAX_DATA_DIR overrides, MAVIS_DATA_DIR is the compatibility
 * fallback) and rescans that directory automatically. The repository root is not a
 * clean MiniMax package — it carries the other hosts' manifests, docs, roles, tests and
 * .git — so this script assembles a minimal native MiniMax package in a staging
 * directory and swaps it into place:
 *
 *   .minimax-plugin/plugin.json   the native manifest (version, 79 skills, hooks)
 *   icon.png / icon-dark.png      the package icons the manifest names
 *   skills/                       every skill of the bundle (tests excluded)
 *   hooks/hooks-minimax.json      the MiniMax hook registration (10 s handler cap)
 *   hooks/lib/                    the shared cores, the Claude adapters, the *-minimax bridge
 *   scripts/roles.mjs             the role map the skill-gate and plan-context cores import
 *
 * --role <analyst|architect|dev|writer|qa> installs the skills-only role plugin
 * (specialist-<role>, from roles/<role>/skills) instead of the full bundle. Installing
 * a role beside the bundle collides by skill name — the role packages are meant to be
 * used instead of the bundle, like the role plugins on the other hosts.
 *
 * Usage:
 *   node scripts/install-minimax.mjs [--data-dir <dir>] [--role <role>]
 *   node scripts/install-minimax.mjs [--data-dir <dir>] --uninstall [--role <role>]
 *
 * Exit codes: 0 — installed/removed, 2 — usage error, 1 — failure.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { roleNames } from "./roles.mjs";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));

/** The data directory MiniMax Code reads: flag > MINIMAX_DATA_DIR > MAVIS_DATA_DIR > ~/.minimax. */
export function resolveMinimaxDataDir(env = process.env, home = homedir()) {
  const fromEnv = env.MINIMAX_DATA_DIR || env.MAVIS_DATA_DIR;
  return fromEnv ? resolve(fromEnv) : join(home, ".minimax");
}

function walkFiles(root, base = "") {
  const out = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walkFiles(join(root, entry.name), rel));
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

const isTestFile = (rel) => rel.endsWith(".test.mjs");

/** Copies a source tree into the staging package, skipping test twins. Returns the
 *  package-relative files copied. */
function copyTree(repoRoot, staging, sourceRel, destRel = sourceRel) {
  const src = join(repoRoot, ...sourceRel.split("/"));
  if (!existsSync(src)) throw new Error(`missing source directory: ${sourceRel}`);
  const copied = [];
  for (const rel of walkFiles(src)) {
    if (isTestFile(rel)) continue;
    const from = join(src, ...rel.split("/"));
    const to = join(staging, ...`${destRel}/${rel}`.split("/"));
    mkdirSync(dirname(to), { recursive: true });
    cpSync(from, to);
    copied.push(`${destRel}/${rel}`);
  }
  return copied;
}

/** Builds the package for the full bundle or one role into the staging directory.
 *  Returns the package manifest plus the list of package-relative files. */
export function assembleMinimaxPackage({ repoRoot = REPO_ROOT, staging, role = null }) {
  mkdirSync(staging, { recursive: true });
  const files = [];
  let manifest;
  if (role) {
    const roleManifestPath = join(repoRoot, "roles", role, ".claude-plugin", "plugin.json");
    if (!existsSync(roleManifestPath)) throw new Error(`unknown role: ${role}`);
    const roleManifest = JSON.parse(readFileSync(roleManifestPath, "utf8"));
    const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
    const skillsRoot = join(repoRoot, "roles", role, "skills");
    const names = readdirSync(skillsRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(skillsRoot, d.name, "SKILL.md")))
      .map((d) => d.name)
      .sort();
    for (const icon of ["icon.png", "icon-dark.png"]) {
      cpSync(join(repoRoot, icon), join(staging, icon));
      files.push(icon);
    }
    files.push(...copyTree(repoRoot, staging, `roles/${role}/skills`, "skills"));
    manifest = {
      schemaVersion: 1,
      name: `specialist-${role}`,
      displayName: `Specialist (${role})`,
      version: pkg.version,
      description: roleManifest.description,
      author: "Specialist",
      icon: "icon.png",
      darkIcon: "icon-dark.png",
      category: "Code",
      exampleQueries: [
        `Use the specialist ${role} role to turn this task into the next artifact`,
        "Route this task to the right role skill with dispatch",
      ],
      apps: [],
      mcpServers: [],
      skills: names.map((n) => `skills/${n}/SKILL.md`),
    };
  } else {
    const source = JSON.parse(readFileSync(join(repoRoot, ".minimax-plugin", "plugin.json"), "utf8"));
    manifest = { ...source };
    mkdirSync(join(staging, ".minimax-plugin"), { recursive: true });
    writeFileSync(join(staging, ".minimax-plugin", "plugin.json"), JSON.stringify(manifest, null, 2) + "\n");
    files.push(".minimax-plugin/plugin.json");
    for (const iconField of ["icon", "darkIcon"]) {
      const icon = manifest[iconField];
      if (!icon) continue;
      cpSync(join(repoRoot, ...icon.split("/")), join(staging, ...icon.split("/")));
      files.push(icon);
    }
    const skillDirs = (manifest.skills ?? [])
      .map((rel) => rel.replace(/^skills\//, "").replace(/\/SKILL\.md$/, ""));
    for (const name of skillDirs) {
      files.push(...copyTree(repoRoot, staging, `skills/${name}`, `skills/${name}`));
    }
    for (const hookDoc of manifest.hooks ?? []) {
      cpSync(join(repoRoot, ...hookDoc.split("/")), join(staging, ...hookDoc.split("/")));
      files.push(hookDoc);
    }
    files.push(...copyTree(repoRoot, staging, "hooks/lib", "hooks/lib"));
    mkdirSync(join(staging, "scripts"), { recursive: true });
    cpSync(join(repoRoot, "scripts", "roles.mjs"), join(staging, "scripts", "roles.mjs"));
    files.push("scripts/roles.mjs");
  }
  const manifestRel = role ? ".minimax-plugin/plugin.json" : ".minimax-plugin/plugin.json";
  if (role) {
    mkdirSync(join(staging, ".minimax-plugin"), { recursive: true });
    writeFileSync(join(staging, manifestRel), JSON.stringify(manifest, null, 2) + "\n");
    files.push(manifestRel);
  }
  return { manifest, files: [...new Set(files)] };
}

/** Installs the package into <dataDir>/plugins/<name>/ atomically: build in a staging
 *  directory outside plugins/ (the scanner never sees a half-written package), move the
 *  previous install aside, rename the staging tree into place, then drop the old copy. */
export function installMinimax({ repoRoot = REPO_ROOT, dataDir, role = null } = {}) {
  if (!dataDir) throw new Error("dataDir is required");
  const resolvedRole = role || null;
  if (resolvedRole && !roleNames().includes(resolvedRole)) {
    throw new Error(`unknown role "${resolvedRole}" (expected: ${roleNames().join("|")})`);
  }
  const name = resolvedRole ? `specialist-${resolvedRole}` : "specialist";
  const pluginsRoot = join(dataDir, "plugins");
  mkdirSync(pluginsRoot, { recursive: true });
  const staging = mkdtempSync(join(dataDir, ".minimax-install-"));
  const target = join(pluginsRoot, name);
  const backup = join(dataDir, `.minimax-previous-${name}-${process.pid}`);
  try {
    const { manifest, files } = assembleMinimaxPackage({ repoRoot, staging, role: resolvedRole });
    if (existsSync(backup)) rmSync(backup, { recursive: true, force: true });
    const hadPrevious = existsSync(target);
    if (hadPrevious) renameSync(target, backup);
    try {
      renameSync(staging, target);
    } catch (error) {
      if (hadPrevious && existsSync(backup) && !existsSync(target)) renameSync(backup, target);
      throw error;
    }
    if (hadPrevious) rmSync(backup, { recursive: true, force: true });
    return { target, name, version: manifest.version, files, role: resolvedRole };
  } catch (error) {
    if (existsSync(staging)) rmSync(staging, { recursive: true, force: true });
    throw error;
  }
}

/** Removes one installed local MiniMax package. Returns whether it existed. */
export function uninstallMinimax({ dataDir, role = null } = {}) {
  if (!dataDir) throw new Error("dataDir is required");
  const name = role ? `specialist-${role}` : "specialist";
  const target = join(dataDir, "plugins", name);
  const existed = existsSync(target);
  if (existed) rmSync(target, { recursive: true, force: true });
  return { target, name, existed };
}

function parseArgs(argv) {
  const opts = { dataDir: null, role: null, uninstall: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--data-dir") {
      const value = argv[++i];
      if (!value) throw new Error("--data-dir needs a value");
      opts.dataDir = value;
    } else if (arg === "--role") {
      const value = argv[++i];
      if (!value) throw new Error("--role needs a value");
      opts.role = value;
    } else if (arg === "--uninstall") {
      opts.uninstall = true;
    } else if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else {
      throw new Error(`unexpected argument: ${arg}`);
    }
  }
  return opts;
}

const USAGE = `Usage: node scripts/install-minimax.mjs [--data-dir <dir>] [--role analyst|architect|dev|writer|qa]
       node scripts/install-minimax.mjs [--data-dir <dir>] --uninstall [--role <role>]

Installs the specialist bundle (or one skills-only role plugin) into
<data-dir>/plugins/<name>/ — data-dir defaults to ~/.minimax, overridden by
MINIMAX_DATA_DIR (MAVIS_DATA_DIR is the compatibility fallback). MiniMax Code
discovers local plugins in that directory automatically.`;

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`Error: ${error.message}\n\n${USAGE}`);
    process.exit(2);
  }
  if (opts.help) {
    console.log(USAGE);
    process.exit(0);
  }
  const dataDir = opts.dataDir ? resolve(opts.dataDir) : resolveMinimaxDataDir();
  try {
    if (opts.role && !roleNames().includes(opts.role)) {
      console.error(`Error: unknown role "${opts.role}" (expected: ${roleNames().join("|")})`);
      process.exit(2);
    }
    if (opts.uninstall) {
      const result = uninstallMinimax({ dataDir, role: opts.role });
      console.log(
        result.existed
          ? `Removed ${result.name} from ${result.target}`
          : `${result.name} is not installed in ${dirname(result.target)}`,
      );
      process.exit(0);
    }
    const result = installMinimax({ dataDir, role: opts.role });
    console.log(`Installed ${result.name} ${result.version} -> ${result.target}`);
    console.log(`Files: ${result.files.length}`);
    console.log("MiniMax Code rescans local plugins automatically; a newly discovered plugin is enabled by default.");
    if (!result.role) {
      console.log("Hooks registered: spec-gate, config-guard, skill-gate, bash-policy, mutation-guard, secrets-guard, vuln-guard, git-watch, edit-guard, plan-context, codestyle-reminder, product-gate, kb-gate (suite-gate is not wired — MiniMax caps hook handlers at 10 s).");
    }
    process.exit(0);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
}

const invokedDirectly =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) main();
