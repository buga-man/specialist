/**
 * The code map file layer — discovery, digests, the derived index.
 *
 * Contract:
 *   readConfig(projectDir)            → { roots, include, exclude } (validated)
 *   discoverFiles(projectDir, config) → sorted posix rel paths
 *   buildIndex(projectDir)            → { total, reused, reparsed, removed,
 *                                         unresolved } — re-reads every source
 *                                         whose stat moved; the rest is reused
 *   compareIndex(projectDir)          → { state: fresh|stale|missing, reason?,
 *                                         changed, added, missing }
 *   ensureFreshIndex(projectDir)      → { index, rebuilt, compare, summary? }
 *   readIndex / cleanIndex / toGraph  → as named
 *
 * Freshness is digest-only at the record level: hashes are sha1 over
 * CRLF-normalized text (the kb-core approach), so an autocrlf checkout cannot
 * false-stale. The stat gate (mtime + bytes) decides only *whether to rehash*,
 * never freshness by itself, and mtimes are never trusted as dates. The index
 * carries no timestamps: two builds of an untouched tree are byte-identical.
 * Every build re-reads from sources — the previous index is only reused as a
 * stat cache, never regenerated from itself (CODESTYLE §9).
 *
 * `node_modules`, `.git`, `.codemap`, `dist`, and `build` are always skipped;
 * a project may exclude more through `.codemap.json` (roots / include /
 * exclude). The artifact directory is untracked twice over: the self-`.gitignore`
 * inside it, and the root `.gitignore` line maintained in this repo.
 *
 * Consumers: codemap.mjs (CLI), the tests.
 * Fail-safe: a broken `.codemap.json` throws with a clear message (the CLI
 * turns it into exit 1); discovery swallows unreadable directories.
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, statSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parseFile, buildGraph, CODEMAP_SHAPE_VERSION, CODEMAP_EXTS } from "./codemap-core.mjs";

const IGNORED_DIRS = new Set(["node_modules", ".git", ".codemap", "dist", "build"]);
const CONFIG_NAME = ".codemap.json";
const INDEX_DIR = ".codemap";
const INDEX_NAME = "index.json";

export function readConfig(projectDir) {
  const path = join(projectDir, CONFIG_NAME);
  let raw = {};
  if (existsSync(path)) {
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(path, "utf8"));
    } catch (e) {
      throw new Error(CONFIG_NAME + " is not valid JSON: " + e.message);
    }
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error(CONFIG_NAME + " must hold an object");
    }
    for (const key of ["roots", "include", "exclude"]) {
      if (parsed[key] !== undefined && !Array.isArray(parsed[key])) {
        throw new Error(CONFIG_NAME + ' field "' + key + '" must be an array');
      }
    }
    raw = parsed;
  }
  return {
    roots: raw.roots ?? ["."],
    include: raw.include ?? [...CODEMAP_EXTS],
    exclude: raw.exclude ?? [],
  };
}

function configFingerprint(config) {
  return computeHash(JSON.stringify({
    shape: CODEMAP_SHAPE_VERSION,
    roots: config.roots,
    include: config.include,
    exclude: config.exclude,
  }));
}

/** sha1 over CRLF-normalized text — the kb-core computeHash approach. */
export function computeHash(text) {
  return createHash("sha1").update(text.replace(/\r\n/g, "\n"), "utf8").digest("hex");
}

export function discoverFiles(projectDir, config) {
  const out = [];
  const exclude = [...IGNORED_DIRS, ...config.exclude];
  const isExcluded = (rel, name) =>
    exclude.includes(name) ||
    exclude.some((e) => e.includes("/") && (rel === e || rel.startsWith(e + "/")));
  const walk = (dir, relBase) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // unreadable directory — skipped, not fatal
    }
    for (const entry of entries) {
      const rel = relBase ? relBase + "/" + entry.name : entry.name;
      if (isExcluded(rel, entry.name)) continue;
      if (entry.isDirectory()) walk(join(dir, entry.name), rel);
      else if (entry.isFile() && config.include.some((ext) => entry.name.endsWith(ext))) out.push(rel);
    }
  };
  for (const root of config.roots) {
    walk(join(projectDir, root), root === "." ? "" : root.replace(/\/+$/, ""));
  }
  return out.sort();
}

export function buildIndex(projectDir) {
  const config = readConfig(projectDir);
  const paths = discoverFiles(projectDir, config);
  const fingerprint = configFingerprint(config);
  const old = readIndex(projectDir);
  const reusable = old && old.shape === CODEMAP_SHAPE_VERSION && old.config === fingerprint
    ? old.files
    : null;
  const files = {};
  const parsed = [];
  let reused = 0;
  let reparsed = 0;
  for (const rel of paths) {
    const abs = join(projectDir, rel);
    const st = statSync(abs);
    const prev = reusable ? reusable[rel] : null;
    if (prev && prev.bytes === st.size && prev.mtime === st.mtimeMs) {
      files[rel] = prev;
      parsed.push({ path: rel, exports: prev.exports, imports: prev.imports, symbols: prev.symbols, calls: prev.calls });
      reused++;
      continue;
    }
    const source = readFileSync(abs, "utf8");
    const rec = parseFile(source, rel);
    files[rel] = {
      hash: computeHash(source),
      bytes: st.size,
      mtime: st.mtimeMs,
      exports: rec.exports,
      imports: rec.imports,
      symbols: rec.symbols,
      calls: rec.calls,
    };
    parsed.push(rec);
    reparsed++;
  }
  const graph = buildGraph(parsed);
  const removed = reusable
    ? Object.keys(reusable).filter((p) => !files[p]).length
    : 0;
  const index = { schema: 1, shape: CODEMAP_SHAPE_VERSION, config: fingerprint, files };
  const dir = join(projectDir, INDEX_DIR);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, INDEX_NAME), Buffer.from(JSON.stringify(index), "utf8"));
  const gitignorePath = join(dir, ".gitignore");
  if (!existsSync(gitignorePath)) writeFileSync(gitignorePath, Buffer.from("*\n", "utf8"));
  return { total: paths.length, reused, reparsed, removed, unresolved: graph.unresolved };
}

export function readIndex(projectDir) {
  const path = join(projectDir, INDEX_DIR, INDEX_NAME);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null; // a corrupt index is as good as a missing one
  }
}

export function compareIndex(projectDir) {
  const index = readIndex(projectDir);
  if (!index) return { state: "missing", changed: [], added: [], missing: [] };
  const config = readConfig(projectDir);
  if (index.shape !== CODEMAP_SHAPE_VERSION) {
    return { state: "stale", reason: "shape", changed: [], added: discoverFiles(projectDir, config), missing: [] };
  }
  if (index.config !== configFingerprint(config)) {
    return { state: "stale", reason: "config", changed: [], added: discoverFiles(projectDir, config), missing: [] };
  }
  const changed = [];
  const added = [];
  const missing = [];
  const paths = new Set(discoverFiles(projectDir, config));
  for (const rel of [...paths].sort()) {
    const rec = index.files[rel];
    if (!rec) { added.push(rel); continue; }
    const st = statSync(join(projectDir, rel));
    if (rec.bytes !== st.size || rec.mtime !== st.mtimeMs) changed.push(rel);
  }
  for (const rel of Object.keys(index.files).sort()) {
    if (!paths.has(rel)) missing.push(rel);
  }
  const state = changed.length || added.length || missing.length ? "stale" : "fresh";
  return { state, changed, added, missing };
}

export function ensureFreshIndex(projectDir) {
  const compare = compareIndex(projectDir);
  if (compare.state !== "fresh") {
    const summary = buildIndex(projectDir);
    return { index: readIndex(projectDir), rebuilt: true, compare, summary };
  }
  return { index: readIndex(projectDir), rebuilt: false, compare };
}

export function cleanIndex(projectDir) {
  const dir = join(projectDir, INDEX_DIR);
  if (!existsSync(dir)) return false;
  rmSync(dir, { recursive: true, force: true });
  return true;
}

/** Turn a stored index into the queryable graph (resolution runs fresh). */
export function toGraph(index) {
  const parsed = Object.entries(index.files).map(([path, rec]) => ({
    path,
    exports: rec.exports,
    imports: rec.imports,
    symbols: rec.symbols,
    calls: rec.calls,
  }));
  return buildGraph(parsed);
}
