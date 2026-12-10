/**
 * product-core.mjs — the pure core of the product layer. This file grows with
 * the 0.62 plan: discovery and the manifest contract now; the exclude engine,
 * the git classification, the catalog and the fan-out search in the later
 * tasks. The house rule holds — pure functions, I/O only at the edges the plan
 * names.
 */
import { spawnSync } from 'node:child_process';
import {
  closeSync,
  existsSync,
  fstatSync,
  mkdirSync,
  renameSync,
  writeFileSync,
  openSync,
  readSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
} from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { matchesPattern } from "../../../kb-index/scripts/lib/kb-core.mjs";

export const PRODUCT_DIR = ".product";
export const MANIFEST_NAME = "product.json";
export const CATALOG_NAME = "members.json";
export const MANIFEST_SCHEMA = 1;
export const CATALOG_SCHEMA = 1;
const KINDS = new Set(["repo", "docs"]);

/** A directory whose .git is a file is a worktree of another repository —
 *  never a member, never a product root resident we index (the Layer 0
 *  duplicate rule). */
export function worktreeAt(dir) {
  try {
    return statSync(join(dir, ".git")).isFile();
  } catch {
    return false;
  }
}

/** Walk up from startDir to the nearest directory holding
 *  .product/product.json. Every step goes through realpath, so a junction
 *  cannot loop the walk; not found → null. */
export function walkUp(startDir) {
  let dir;
  try {
    dir = realpathSync(startDir);
  } catch {
    return null;
  }
  const seen = new Set();
  for (;;) {
    if (seen.has(dir)) return null;
    seen.add(dir);
    if (existsSync(join(dir, PRODUCT_DIR, MANIFEST_NAME))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    try {
      dir = realpathSync(parent);
    } catch {
      return null;
    }
  }
}

/** Load and validate .product/product.json — the person-owned declaration.
 *  Corrupt JSON is an error naming the file; a higher schema is refused loudly
 *  with the number (no silent reinterpretation); member paths are relative
 *  (absolute and `..` rejected); names are unique; kind ∈ {repo, docs}; a
 *  worktree member is refused with a named reason. Returns the normalized
 *  manifest with `root` (two levels above the manifest file). */
export function loadProductManifest(manifestPath) {
  let raw;
  try {
    raw = readFileSync(manifestPath, "utf8");
  } catch (e) {
    throw new Error(`product.json: unreadable — ${e.message}`);
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    throw new Error(`product.json: corrupt — ${e.message} (${manifestPath})`);
  }
  if (data.schema !== MANIFEST_SCHEMA) {
    throw new Error(
      `product.json: schema ${JSON.stringify(data.schema)} is not supported — ` +
      `this build speaks schema ${MANIFEST_SCHEMA}`,
    );
  }
  if (typeof data.product !== "string" || !data.product.trim()) {
    throw new Error(`product.json: "product" must be a non-empty string`);
  }
  if (!Array.isArray(data.members)) {
    throw new Error(`product.json: "members" must be an array`);
  }
  for (const key of ["excludes", "docs"]) {
    const v = data[key];
    if (v !== undefined && !Array.isArray(v)) {
      throw new Error(`product.json: "${key}" must be an array of globs`);
    }
  }
  const root = dirname(dirname(manifestPath));
  const seen = new Set();
  const members = data.members.map((m, i) => {
    const at = `members[${i}]`;
    if (!m || typeof m !== "object") {
      throw new Error(`product.json: ${at} is not an object`);
    }
    const { name, path, kind, excludes } = m;
    if (typeof name !== "string" || !name.trim()) {
      throw new Error(`product.json: ${at} — "name" must be a non-empty string`);
    }
    if (seen.has(name)) {
      throw new Error(`product.json: ${at} — duplicate member name "${name}"`);
    }
    seen.add(name);
    if (typeof path !== "string" || !path.trim()) {
      throw new Error(`product.json: ${at} — "path" must be a non-empty string`);
    }
    if (isAbsolute(path) || /^[a-zA-Z]:/.test(path)) {
      throw new Error(
        `product.json: ${at} — absolute paths are rejected; the manifest is relative and portable`,
      );
    }
    if (path.split(/[\\/]/).includes("..")) {
      throw new Error(`product.json: ${at} — ".." escapes the product root; rejected`);
    }
    if (!KINDS.has(kind)) {
      throw new Error(
        `product.json: ${at} — kind must be "repo" or "docs" (got ${JSON.stringify(kind)})`,
      );
    }
    if (excludes !== undefined && !Array.isArray(excludes)) {
      throw new Error(`product.json: ${at} — "excludes" must be an array of globs`);
    }
    if (kind === "repo" && worktreeAt(join(root, path))) {
      throw new Error(
        `product.json: ${at} — "${name}" is a worktree (.git is a file); a worktree is never a member`,
      );
    }
    return { name, path, kind, excludes: excludes ?? [] };
  });
  return {
    root,
    product: data.product,
    schema: MANIFEST_SCHEMA,
    members,
    excludes: data.excludes ?? [],
    docs: data.docs ?? [],
  };
}

/** Member entries resolved to absolute paths (uniqueness re-checked at the
 *  resolution boundary, though manifest validation already guarantees it). */
export function resolveMembers(manifest) {
  const seen = new Set();
  return manifest.members.map((m) => {
    if (seen.has(m.name)) {
      throw new Error(`product: duplicate member name "${m.name}"`);
    }
    seen.add(m.name);
    return { ...m, absPath: join(manifest.root, m.path) };
  });
}

// ── The exclude engine ──────────────────────────────────────────────────────

/** Layer 0 — built-in, not product-configurable (design §5.1). A directory
 *  match hides the whole subtree; a state directory is product/repo
 *  infrastructure, never corpus. If one of these misfires for a repository,
 *  the defaults are buggy — fix them here, not in a product manifest. */
export const LAYER0_DIRS = [
  "node_modules", "vendor", "target", "__pycache__", "venv", ".venv",
  ".gradle", "dist", "build", "out", "coverage", ".next", ".cache",
  ".git", ".svn", ".hg", ".kbindex", ".codemap", ".spec-gate", ".product",
];
export const LAYER0_FILES = [
  "**/*.min.js", "**/*.map",
  "**/package-lock.json", "**/yarn.lock", "**/pnpm-lock.yaml",
  "**/Cargo.lock", "**/poetry.lock",
];
export const LAYER0_BINARY_LIMIT = 1024 * 1024; // 1 MiB, magic bytes checked at walk time
const LAYER0_DIR_SET = new Set(LAYER0_DIRS);

/** Whether the file is an oversized executable artifact (design §5.1: binaries
 *  over 1 MiB by magic bytes — the PE `MZ` and the ELF marks only). */
export function isBinaryArtifact(absPath) {
  let fd;
  try {
    fd = openSync(absPath, "r");
    if (fstatSync(fd).size <= LAYER0_BINARY_LIMIT) return false;
    const head = Buffer.alloc(4);
    readSync(fd, head, 0, 4, 0);
    return head[0] === 0x4d && head[1] === 0x5a || // MZ
      head[0] === 0x7f && head[1] === 0x45 && head[2] === 0x4c && head[3] === 0x46; // \x7fELF
  } catch {
    return false;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/** The three layers resolved to plain pattern lists — the union the walk and
 *  the fingerprint both consume. `kbindexConfig` is the member's parsed
 *  `.kbindex.json` (Layer 2), `{exclude: [...]}` or undefined. */
export function resolveExcludeUnion(manifest, member, kbindexConfig) {
  return {
    manifestPatterns: [...(manifest.excludes ?? [])],
    memberPatterns: [...(member.excludes ?? [])],
    kbindexPatterns: [...(kbindexConfig?.exclude ?? [])],
  };
}

/** Why a path is invisible: the first matching layer wins (0 → 1 → 2). Two
 *  coordinate systems: Layer 0 and the manifest globs live in product-root
 *  coordinates, the member and .kbindex.json globs live in member-relative
 *  coordinates (memberRel; equal to relPath when the walk started at the
 *  member root). The structural verdicts (worktree, junction, binary) come
 *  back from the walk, not from here — they need stat. */
export function excludeVerdict(relPath, union, { memberRel = relPath } = {}) {
  const dirHit = relPath.split("/").find((seg) => LAYER0_DIR_SET.has(seg));
  if (dirHit) return { hidden: true, layer: 0, pattern: dirHit, kind: "dir" };
  const fileHit = LAYER0_FILES.find((p) => matchesPattern(p, relPath));
  if (fileHit) return { hidden: true, layer: 0, pattern: fileHit, kind: "file" };
  const mHit = union.manifestPatterns.find((p) => matchesPattern(p, relPath));
  if (mHit) return { hidden: true, layer: 1, pattern: mHit, kind: "manifest" };
  const memHit = union.memberPatterns.find((p) => matchesPattern(p, memberRel));
  if (memHit) return { hidden: true, layer: 1, pattern: memHit, kind: "member" };
  const l2Hit = union.kbindexPatterns.find((p) => matchesPattern(p, memberRel));
  if (l2Hit) return { hidden: true, layer: 2, pattern: l2Hit, kind: "kbindex" };
  return { hidden: false };
}

/** Stable stringify (sorted object keys, arrays in order) for the
 *  fingerprints. */
export function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** FNV-1a 32-bit, hex — the small non-crypto stamp the fingerprints use. */
export function fnv1a32(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/** The union fingerprint that joins the comparable state — the 0.61.2 lesson
 *  lifted to the product level: an exclude change must invalidate the catalog,
 *  not silently keep it "fresh". */
export function excludeFingerprint(union) {
  return fnv1a32(stableStringify({
    layer0: [...LAYER0_DIRS, ...LAYER0_FILES, LAYER0_BINARY_LIMIT],
    layer1Manifest: union.manifestPatterns,
    layer1Member: union.memberPatterns,
    layer2: union.kbindexPatterns,
  }));
}

/** The visible-path walk: Layer 0–2 verdicts, the structural skips (worktree,
 *  junction, unreadable) and the binary guard — every absorbed path goes to
 *  `onAbsorbed(relPath, verdict)` (§5.6: nothing is absorbed silently).
 *  Returns the visible files as `{rel, abs}`. */
export function walkVisible(rootDir, union, onAbsorbed = () => {}, { relPrefix = "" } = {}) {
  const out = [];
  const stack = [["", rootDir]];
  while (stack.length) {
    const [rel, abs] = stack.pop();
    let entries;
    try {
      entries = readdirSync(abs, { withFileTypes: true });
    } catch {
      if (rel) onAbsorbed(rel, { hidden: true, layer: 0, pattern: "<unreadable>", kind: "dir" });
      continue;
    }
    for (const e of entries) {
      const childRel = rel ? `${rel}/${e.name}` : e.name;
      const childAbs = join(abs, e.name);
      const fullRel = relPrefix ? `${relPrefix}/${childRel}` : childRel;
      if (e.isSymbolicLink()) {
        onAbsorbed(childRel, { hidden: true, layer: 0, pattern: "<junction>", kind: "link" });
        continue;
      }
      if (e.isDirectory()) {
        if (worktreeAt(childAbs)) {
          onAbsorbed(childRel, { hidden: true, layer: 0, pattern: "<worktree>", kind: "dir" });
          continue;
        }
        const verdict = excludeVerdict(fullRel, union, { memberRel: childRel });
        if (verdict.hidden) {
          onAbsorbed(childRel, verdict);
          continue;
        }
        stack.push([childRel, childAbs]);
        continue;
      }
      const verdict = excludeVerdict(fullRel, union, { memberRel: childRel });
      if (verdict.hidden) {
        onAbsorbed(childRel, verdict);
        continue;
      }
      if (isBinaryArtifact(childAbs)) {
        onAbsorbed(childRel, { hidden: true, layer: 0, pattern: "<binary>", kind: "file" });
        continue;
      }
      out.push({ rel: childRel, abs: childAbs });
    }
  }
  return out;
}

// ── Git classification and head stamps ─────────────────────────────────────

/** The HEAD commit of a repository directory, worktrees included (their .git
 *  is a file pointing at the real gitdir). The read is disk-first: HEAD → the
 *  loose ref → packed-refs; `git rev-parse HEAD` is the fallback (a real
 *  worktree keeps its branch refs in the common dir). Never throws — null
 *  when nothing resolves. Returns the short (7-char) hash. */
export function readHead(dir) {
  const gitPath = join(dir, ".git");
  let gitDir;
  try {
    const st = statSync(gitPath);
    if (st.isFile()) {
      const line = readFileSync(gitPath, "utf8").trim();
      const m = line.match(/^gitdir:\s*(.+)$/);
      if (!m) return null;
      gitDir = m[1].startsWith("/") ? m[1] : join(dir, m[1]);
      if (!statSync(gitDir).isDirectory()) return null;
    } else if (st.isDirectory()) {
      gitDir = gitPath;
    } else {
      return null;
    }
  } catch {
    return null;
  }
  const SHORT = /^[0-9a-f]{40}$/;
  try {
    const head = readFileSync(join(gitDir, "HEAD"), "utf8").trim();
    const m = head.match(/^ref:\s*(.+)$/);
    if (m) {
      const ref = m[1];
      try {
        const h = readFileSync(join(gitDir, ref), "utf8").trim();
        if (SHORT.test(h)) return h.slice(0, 7);
      } catch { /* the ref is packed */ }
      try {
        const packed = readFileSync(join(gitDir, "packed-refs"), "utf8");
        const line = packed.split("\n").find(
          (l) => !l.startsWith("#") && !l.startsWith("^") && l.endsWith(` ${ref}`),
        );
        if (line) {
          const h = line.split(" ")[0];
          if (SHORT.test(h)) return h.slice(0, 7);
        }
      } catch { /* no packed-refs */ }
    } else if (SHORT.test(head)) {
      return head.slice(0, 7);
    }
  } catch { /* fall through to the spawn */ }
  const res = spawnSync("git", ["rev-parse", "HEAD"], { cwd: dir, encoding: "utf8" });
  if (res.status === 0) return res.stdout.trim().slice(0, 7);
  return null;
}

/** The freshness stamp of a `kind: docs` member: an FNV-1a over the visible
 *  files' relative paths and content hashes, sorted — stable, order-free, and
 *  mtime-free (design §3.3). */
export function contentHash(dir, union = resolveExcludeUnion({}, {}, undefined)) {
  const files = walkVisible(dir, union)
    .map(({ rel, abs }) => ({ rel, h: fnv1a32(readFileSync(abs, "utf8")) }))
    .sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
  return fnv1a32(stableStringify(files));
}

// ── The catalog (members.json) ─────────────────────────────────────────────

/** The member's Layer 2 config, read leniently: an unreadable or corrupt
 *  `.kbindex.json` contributes no Layer 2 — the index's own gate owns its
 *  config errors. */
function kbindexConfigAt(dir) {
  try {
    const data = JSON.parse(readFileSync(join(dir, ".kbindex.json"), "utf8"));
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

/** Compute the catalog from live disk state — heads (or docs hashes), the
 *  exclude fingerprints, the presence marks; plus the manifest hash. Derived
 *  and cheap; nothing here mutates or writes. */
export function computeCatalog(root, manifest) {
  const out = {
    schema: CATALOG_SCHEMA,
    manifestHash: fnv1a32(stableStringify({
      product: manifest.product,
      members: manifest.members,
      excludes: manifest.excludes,
      docs: manifest.docs,
    })),
    members: {},
  };
  for (const member of manifest.members) {
    const abs = join(root, member.path);
    const union = resolveExcludeUnion(manifest, member, kbindexConfigAt(abs));
    const entry = { excludeFingerprint: excludeFingerprint(union) };
    if (member.kind === "docs") {
      entry.head = null;
      entry.docsHash = contentHash(abs, union);
    } else {
      entry.head = readHead(abs);
      entry.docsHash = null;
    }
    entry.kbindex = existsSync(join(abs, ".kbindex")) ? "present" : "missing";
    entry.codemap = existsSync(join(abs, ".codemap")) ? "present" : "missing";
    out.members[member.name] = entry;
  }
  return out;
}

export function catalogPath(root) {
  return join(root, PRODUCT_DIR, CATALOG_NAME);
}

/** Load the stored catalog: absent, corrupt, torn or higher-schema → null.
 *  Derived and erasable — rebuilt from live, never fatal, never partially
 *  read (the §3 contract bar). */
export function loadCatalog(root) {
  let raw;
  try {
    raw = readFileSync(catalogPath(root), "utf8");
  } catch {
    return null;
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || data.schema !== CATALOG_SCHEMA) return null;
  return data;
}

/** Save the catalog atomically (temp file + rename) — an interleaved Stop
 *  cannot tear the file; the derived file's self-healing is the answer to the
 *  concurrency question. */
export function saveCatalog(root, catalog) {
  const dir = join(root, PRODUCT_DIR);
  mkdirSync(dir, { recursive: true });
  const tmp = join(dir, `${CATALOG_NAME}.tmp-${process.pid}-${Date.now()}`);
  writeFileSync(tmp, JSON.stringify(catalog, null, 2));
  renameSync(tmp, catalogPath(root));
}

/** The comparison the advisory and the gate speak: which members moved heads,
 *  which moved fingerprints, whether the manifest itself moved. */
export function compareCatalog(live, stored) {
  const staleHeads = [];
  const fingerprintChanged = [];
  for (const [name, entry] of Object.entries(live.members)) {
    const old = stored.members?.[name];
    if (!old) continue;
    if ((entry.head ?? null) !== (old.head ?? null)) staleHeads.push(name);
    if (entry.excludeFingerprint !== old.excludeFingerprint) fingerprintChanged.push(name);
  }
  return {
    manifestChanged: live.manifestHash !== stored.manifestHash,
    staleHeads,
    fingerprintChanged,
  };
}

/** The gate's one-member silent update: recompute just this member's entry
 *  and write the catalog back (creating it when absent — then the manifest
 *  hash is current too). The stored manifest hash is otherwise kept, so a
 *  manifest drift stays visible until `product build` rewrites the catalog.
 *  Idempotent. */
export function updateMemberStamp(root, name) {
  const manifestPath = join(root, PRODUCT_DIR, MANIFEST_NAME);
  const manifest = loadProductManifest(manifestPath);
  const live = computeCatalog(root, manifest);
  const stored = loadCatalog(root);
  if (!stored) {
    saveCatalog(root, live);
    return live.members[name] ?? null;
  }
  const entry = live.members[name];
  if (!entry) return null;
  stored.members[name] = entry;
  saveCatalog(root, stored);
  return entry;
}
