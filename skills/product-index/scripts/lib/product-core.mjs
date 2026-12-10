/**
 * product-core.mjs — the pure core of the product layer. This file grows with
 * the 0.62 plan: discovery and the manifest contract now; the exclude engine,
 * the git classification, the catalog and the fan-out search in the later
 * tasks. The house rule holds — pure functions, I/O only at the edges the plan
 * names.
 */
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";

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
