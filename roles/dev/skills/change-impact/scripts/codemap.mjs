#!/usr/bin/env node
/**
 * codemap — the derived dependency map of a JS/TS, Python, or Rust project.
 *
 * Commands:
 *   build            (re)build the map — .codemap/index.json, untracked
 *   status           the freshness verdict (fresh | stale | missing)
 *   impact <path>    the reverse-dep closure: what breaks when this changes
 *   deps <path>      the forward closure: what this depends on
 *   callers <name>   where a symbol is defined and who calls it
 *   cycles           import cycles (self-loops and SCC > 1)
 *   clean            remove the .codemap/ directory
 *
 * Flags:
 *   --project <dir>  the target project (default: the current directory)
 *   --json           machine-readable output
 *
 * Query commands auto-build the map when it is missing or stale; the map is
 * derived and is never edited by hand. Path arguments accept a cwd-relative or
 * project-relative or absolute path. Exit codes: 0 ok · 1 runtime error ·
 * 2 usage error. Run: node skills/change-impact/scripts/codemap.mjs
 *
 * Layers: lib/codemap-core.mjs (language dispatch + graph queries, one parser
 * per language under lib/) + lib/codemap-fs.mjs (files/digests); this file is
 * the thin CLI only.
 */

import { resolve, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { cwd } from "node:process";
import { impactClosure, depsClosure, callersOf, findCycles } from "./lib/codemap-core.mjs";
import { buildIndex, compareIndex, ensureFreshIndex, cleanIndex, toGraph } from "./lib/codemap-fs.mjs";

const USAGE = [
  "codemap — the derived dependency map of a JS/TS, Python, or Rust project",
  "",
  "usage:",
  "  node codemap.mjs build [--project <dir>]",
  "  node codemap.mjs status [--project <dir>]",
  "  node codemap.mjs impact <path> [--project <dir>]",
  "  node codemap.mjs deps <path> [--project <dir>]",
  "  node codemap.mjs callers <name> [--project <dir>]",
  "  node codemap.mjs cycles [--project <dir>]",
  "  node codemap.mjs clean [--project <dir>]",
  "",
  "flags:",
  "  --project <dir>  the target project (default: the current directory)",
  "  --json           machine-readable output",
  "",
  "exit codes: 0 ok / 1 runtime error / 2 usage error",
  "queries auto-build when the map is missing or stale; the map is derived —",
  "never edit .codemap/ by hand.",
].join("\n");

function parseArgs(argv) {
  const args = { _: [], project: null, json: false, help: false, error: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--project") {
      const v = argv[++i];
      if (v === undefined || v.startsWith("--")) {
        args.error = "--project needs a directory";
        if (v !== undefined) i--;
      } else args.project = v;
    } else if (a === "--json") args.json = true;
    else if (a === "--help" || a === "-h") args.help = true;
    else if (a.startsWith("--")) args.error = "unknown flag " + a;
    else args._.push(a);
  }
  return args;
}

const out = (text) => process.stdout.write(Buffer.from(text + "\n", "utf8"));
const err = (text) => process.stderr.write(Buffer.from(text + "\n", "utf8"));
const posix = (p) => p.split("\\").join("/");

/** Accept a cwd-relative, project-relative, or absolute path; match the map. */
function normalizeTarget(projectDir, arg, files) {
  const abs = isAbsolute(arg) ? arg : resolve(cwd(), arg);
  const candidates = [posix(relative(projectDir, abs)), posix(arg)];
  for (const candidate of candidates) if (files[candidate] !== undefined) return candidate;
  return null;
}

function queryGraph(projectDir) {
  const ensured = ensureFreshIndex(projectDir);
  return { graph: toGraph(ensured.index), ensured };
}

function emit(data, json) {
  if (json) out(JSON.stringify(data));
}

const viaSuffix = (via) => (via && via.length > 0 ? " (via: " + via.join(", ") + ")" : "");

function renderImpact(data) {
  out("impact of " + data.root + " — " + data.items.length + " files in the reverse-dep closure");
  for (const item of data.items) {
    out("  depth " + item.depth + ": " + item.path + viaSuffix(item.via));
  }
  if (data.rebuilt) out("  (the map was rebuilt: " + data.summary.total + " files)");
}

function renderDeps(data) {
  out("deps of " + data.root + " — " + data.items.length + " files in the forward closure");
  for (const item of data.items) {
    out("  depth " + item.depth + ": " + item.path + viaSuffix(item.via));
  }
  if (data.rebuilt) out("  (the map was rebuilt: " + data.summary.total + " files)");
}

function renderCallers(data) {
  out("callers of " + data.name);
  if (data.definedIn.length === 0) {
    out("  defined in: (no definition mapped)");
  } else {
    out("  defined in:");
    for (const d of data.definedIn) {
      out("    " + d.file + ":" + d.line + " (" + d.kind + (d.exported ? ", exported" : "") + ")");
    }
  }
  out("  call sites: " + data.calls.length);
  for (const c of data.calls) {
    out("    " + c.file + ":" + c.line + " from " + (c.from ?? "(module top level)"));
  }
}

function renderCycles(data) {
  if (data.cycles.length === 0) out("codemap cycles: none");
  else {
    out("codemap cycles: " + data.cycles.length);
    for (const cycle of data.cycles) out("  " + [...cycle, cycle[0]].join(" -> "));
  }
}

function renderStatus(data) {
  out("codemap status: " + data.state + (data.reason ? " (reason: " + data.reason + ")" : ""));
  for (const key of ["changed", "added", "missing"]) {
    const list = data[key];
    out("  " + key + ": " + list.length);
    for (const p of list) out("    " + p);
  }
}

function renderBuild(data) {
  if (data.total === 0) out("codemap: no mapped files found (.mjs/.ts/.js/.py/.rs) — nothing to map");
  else out("codemap: " + data.total + " files mapped (reused " + data.reused + ", reparsed " + data.reparsed + ", removed " + data.removed + ")");
  out("unresolved calls: " + data.unresolved);
}

function cmdBuild(projectDir, json) {
  const summary = buildIndex(projectDir);
  const data = { command: "build", ...summary };
  if (!json) renderBuild(data);
  emit(data, json);
  return 0;
}

function cmdStatus(projectDir, json) {
  const data = { command: "status", ...compareIndex(projectDir) };
  if (!json) renderStatus(data);
  emit(data, json);
  return 0;
}

function cmdClosure(projectDir, target, json, mode) {
  const { graph, ensured } = queryGraph(projectDir);
  const root = normalizeTarget(projectDir, target, graph.files);
  if (!root) {
    err("codemap: path not mapped — " + target + " (missing, outside the project, or not a mapped extension: .mjs/.ts/.js/.py/.rs)");
    return 1;
  }
  const closure = mode === "impact" ? impactClosure(graph, root) : depsClosure(graph, root);
  const data = {
    command: mode,
    root: closure.root,
    items: closure.items,
    rebuilt: ensured.rebuilt,
    summary: ensured.summary ?? null,
  };
  if (!json) (mode === "impact" ? renderImpact : renderDeps)(data);
  emit(data, json);
  return 0;
}

function cmdCallers(projectDir, name, json) {
  const { graph, ensured } = queryGraph(projectDir);
  const res = callersOf(graph, name);
  if (res.definedIn.length === 0 && res.calls.length === 0) {
    err("codemap: symbol not mapped — " + name);
    return 1;
  }
  const data = { command: "callers", ...res, rebuilt: ensured.rebuilt, summary: ensured.summary ?? null };
  if (!json) renderCallers(data);
  emit(data, json);
  return 0;
}

function cmdCycles(projectDir, json) {
  const { graph, ensured } = queryGraph(projectDir);
  const cycles = findCycles(graph);
  const data = { command: "cycles", cycles, rebuilt: ensured.rebuilt, summary: ensured.summary ?? null };
  if (!json) renderCycles(data);
  emit(data, json);
  return 0;
}

function cmdClean(projectDir, json) {
  const removed = cleanIndex(projectDir);
  const data = { command: "clean", removed };
  if (!json) out(removed ? "codemap: removed .codemap/" : "codemap: nothing to remove");
  emit(data, json);
  return 0;
}

export function main(argv) {
  const args = parseArgs(argv);
  const [command, target] = args._;
  if (args.error) {
    err("codemap: " + args.error);
    return 2;
  }
  if (!command) {
    process.stdout.write(Buffer.from(USAGE + "\n", "utf8"));
    return 2;
  }
  if (args.help) {
    process.stdout.write(Buffer.from(USAGE + "\n", "utf8"));
    return 0;
  }
  const projectDir = resolve(cwd(), args.project ?? ".");
  try {
    switch (command) {
      case "build": return cmdBuild(projectDir, args.json);
      case "status": return cmdStatus(projectDir, args.json);
      case "impact": case "deps":
        if (!target) { err("codemap: " + command + " needs a path"); return 2; }
        return cmdClosure(projectDir, target, args.json, command);
      case "callers":
        if (!target) { err("codemap: callers needs a name"); return 2; }
        return cmdCallers(projectDir, target, args.json);
      case "cycles": return cmdCycles(projectDir, args.json);
      case "clean": return cmdClean(projectDir, args.json);
      default:
        err("codemap: unknown command — " + command);
        return 2;
    }
  } catch (e) {
    err("codemap: " + e.message);
    return 1;
  }
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exit(main(process.argv.slice(2)));
}
