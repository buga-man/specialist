#!/usr/bin/env node
/**
 * opportunity-scan.mjs — resolves the scan context of a root and finds
 * mechanical duplication candidates for the opportunity-scan skill (E4).
 *
 * Modes:
 *   federated          — .product/product.json found (walk-up): scan every
 *                        member; duplication across members is a candidate;
 *   single-repository  — no manifest, but a repository with a kb-index
 *                        (.kbindex, .kbindex.json) or codemap index: scanned
 *                        with the explicit note "single repository, no
 *                        federated search";
 *   refusal            — no manifest, no repository, no indexes: explanation,
 *                        zero candidates, no invented findings.
 *
 * The product-index and kb-index libraries are imported lazily in try/catch:
 * the analyst role ships both, and a missing peer degrades to a local fallback
 * instead of a crash (F-10).
 *
 * Usage: node opportunity-scan.mjs [root] [--json]
 * Exit codes: 0 — scanned or honest refusal, 2 — usage/IO trouble.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

const out = (text) => process.stdout.write(Buffer.from(text, "utf8"));
const note = (text) => process.stderr.write(Buffer.from(text, "utf8"));

async function loadPeer(rel) {
  try {
    return await import(new URL(rel, import.meta.url).href);
  } catch {
    return null;
  }
}

const SKIP_DIRS = new Set([
  ".git", "node_modules", "vendor", "target", "__pycache__", "venv", ".venv",
  ".gradle", "dist", "build", "out", "coverage", ".next", ".cache",
  ".kbindex", ".product", ".codemap", ".idea", ".vscode",
]);
const CODE_EXT = new Set([
  ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".py", ".java", ".kt", ".go",
  ".rb", ".php", ".cs", ".cpp", ".cc", ".c", ".h", ".hpp", ".rs", ".swift",
  ".scala", ".sql", ".sh", ".ps1",
]);
const MAX_FILE_BYTES = 512 * 1024;

function manualWalkUp(startDir) {
  let dir = resolve(startDir);
  for (;;) {
    if (existsSync(join(dir, ".product", "product.json"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function manualGitRoot(startDir) {
  let dir = resolve(startDir);
  for (;;) {
    if (existsSync(join(dir, ".git"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function hasIndex(dir) {
  return (
    existsSync(join(dir, ".kbindex")) ||
    existsSync(join(dir, ".kbindex.json")) ||
    existsSync(join(dir, ".codemap", "index.json"))
  );
}

function walkCode(rootAbs, memberName) {
  const files = [];
  const visit = (dirAbs) => {
    let entries;
    try {
      entries = readdirSync(dirAbs, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const abs = join(dirAbs, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        visit(abs);
        continue;
      }
      if (!entry.isFile()) continue;
      const lower = entry.name.toLowerCase();
      if (lower.endsWith(".min.js") || lower.includes("package-lock") || lower.includes("yarn.lock")) continue;
      const dot = lower.lastIndexOf(".");
      if (dot === -1 || !CODE_EXT.has(lower.slice(dot))) continue;
      let size = 0;
      try {
        size = statSync(abs).size;
      } catch {
        continue;
      }
      if (size > MAX_FILE_BYTES) continue;
      let content = "";
      try {
        content = readFileSync(abs, "utf8");
      } catch {
        continue;
      }
      if (content.includes("\u0000")) continue; // binary
      files.push({
        member: memberName,
        rel: relative(rootAbs, abs).split(sep).join("/"),
        content,
        rawLines: content.split(/\r?\n/),
      });
    }
  };
  visit(rootAbs);
  return files;
}

function isCommentLine(line) {
  return /^(?:\/\/|#|\*|\/\*|--|;)/.test(line);
}

function prepare(file) {
  const normalizedLines = [];
  const lineNoByText = new Map();
  file.rawLines.forEach((raw, idx) => {
    const line = raw.trim().replace(/\s+/g, " ");
    if (!line || isCommentLine(line)) return;
    normalizedLines.push(line);
    if (!lineNoByText.has(line)) lineNoByText.set(line, idx + 1);
  });
  return {
    ...file,
    label: file.member ? file.member + "/" + file.rel : file.rel,
    normalized: normalizedLines.join("\n"),
    normalizedLines,
    lineNoByText,
  };
}

function firstEvidenceLine(file) {
  const first = file.normalizedLines[0];
  return (first && file.lineNoByText.get(first)) || 1;
}

function makeCandidate(n, a, b, relation) {
  const near = relation === "near";
  const evA = a.label + ":" + firstEvidenceLine(a);
  const evB = b.label + ":" + firstEvidenceLine(b);
  const where = a.member && b.member && a.member !== b.member
    ? "between " + a.member + " and " + b.member
    : "inside the repository";
  return {
    id: "OPP-D" + n,
    category: "duplicated functionality",
    kind: "hypothesis",
    hypothesis:
      "Possible duplicated functionality " + where + ": " +
      (near ? "near-identical code" : "identical code") +
      " in " + a.label + " and " + b.label + " — confirm intent before treating as an improvement.",
    evidence: [evA, evB],
    requiresConfirmation: true,
    marker: "requires confirmation from owner",
  };
}

/** Finds duplicated code: exact normalized-content matches and near matches
 *  (shared meaningful lines across owners). Exported for tests. */
export function findDuplicates(files, { crossOwnerOnly = true } = {}) {
  const prepared = files
    .map(prepare)
    .filter((f) => f.normalized.length >= 20 && f.normalizedLines.length > 0);
  const candidates = [];
  const seenPairs = new Set();
  const ownerOf = (f) => (crossOwnerOnly ? f.member || "__single__" : f.label);
  const addCandidate = (a, b, relation) => {
    if (a.label === b.label) return;
    if (crossOwnerOnly && ownerOf(a) === ownerOf(b)) return;
    const key = [a.label, b.label].sort().join("|");
    if (seenPairs.has(key)) return;
    seenPairs.add(key);
    candidates.push(makeCandidate(candidates.length + 1, a, b, relation));
  };

  // Exact normalized-content groups.
  const byContent = new Map();
  for (const f of prepared) {
    const key = f.normalized;
    if (!byContent.has(key)) byContent.set(key, []);
    byContent.get(key).push(f);
  }
  for (const group of byContent.values()) {
    if (group.length < 2) continue;
    const first = group[0];
    for (let i = 1; i < group.length; i++) {
      if (crossOwnerOnly && ownerOf(first) === ownerOf(group[i])) continue;
      addCandidate(first, group[i], "exact");
    }
  }

  // Near matches: share meaningful lines; candidate when containment is high.
  const inverted = new Map();
  for (const f of prepared) {
    for (const line of new Set(f.normalizedLines)) {
      if (line.length < 16) continue;
      if (!inverted.has(line)) inverted.set(line, []);
      inverted.get(line).push(f);
    }
  }
  const pairShared = new Map();
  for (const [line, list] of inverted) {
    if (list.length < 2 || list.length > 40) continue;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (a.label === b.label) continue;
        if (crossOwnerOnly && ownerOf(a) === ownerOf(b)) continue;
        const key = [a.label, b.label].sort().join("|");
        if (!pairShared.has(key)) pairShared.set(key, { a, b, shared: new Set() });
        pairShared.get(key).shared.add(line);
      }
    }
  }
  for (const { a, b, shared } of pairShared.values()) {
    const minLines = Math.min(new Set(a.normalizedLines).size, new Set(b.normalizedLines).size);
    if (shared.size >= 3 && minLines > 0 && shared.size / minLines >= 0.6) {
      addCandidate(a, b, "near");
    }
  }
  return candidates;
}

/** The scan entry point. root may be a product root, a member repository, a
 *  single repository, or a plain folder. Returns a JSON-serializable result. */
export async function scanOpportunities(rootArg) {
  const root = resolve(rootArg || process.cwd());
  let stat;
  try {
    stat = statSync(root);
  } catch (error) {
    return { status: "error", error: "cannot read root " + rootArg + ": " + error.message, candidates: [] };
  }
  if (!stat.isDirectory()) {
    return { status: "error", error: rootArg + " is not a directory", candidates: [] };
  }

  const productCore = await loadPeer("../../product-index/scripts/lib/product-core.mjs");
  let productRoot = null;
  try {
    productRoot = productCore && typeof productCore.walkUp === "function"
      ? productCore.walkUp(root)
      : manualWalkUp(root);
  } catch {
    productRoot = manualWalkUp(root);
  }

  if (productRoot) {
    let manifest;
    try {
      manifest = productCore && typeof productCore.loadProductManifest === "function"
        ? productCore.loadProductManifest(join(productRoot, ".product", "product.json"))
        : JSON.parse(readFileSync(join(productRoot, ".product", "product.json"), "utf8"));
    } catch (error) {
      return {
        status: "error",
        error: ".product/product.json could not be loaded: " + error.message,
        candidates: [],
      };
    }
    const members = (Array.isArray(manifest.members) ? manifest.members : []).map((m) => ({
      name: m.name,
      kind: m.kind || "repo",
      absPath: join(productRoot, m.path),
    }));
    const files = [];
    for (const m of members) {
      if (!existsSync(m.absPath)) continue;
      files.push(...walkCode(m.absPath, m.name));
    }
    const candidates = findDuplicates(files, { crossOwnerOnly: true });
    return {
      status: "ok",
      mode: "federated",
      root: productRoot,
      members: members.map((m) => m.name),
      note: "federated product search across " + members.length + " member(s)",
      candidates,
    };
  }

  // No product manifest: the single-repository fallback through kb-index.
  const kbFs = await loadPeer("../../kb-index/scripts/lib/kb-fs.mjs");
  let gitRoot = null;
  try {
    gitRoot = kbFs && typeof kbFs.gitRoot === "function" ? kbFs.gitRoot(root) : manualGitRoot(root);
  } catch {
    gitRoot = manualGitRoot(root);
  }
  const repoRoot = gitRoot || root;
  const indexed = hasIndex(repoRoot) || (gitRoot && hasIndex(gitRoot));
  if (!indexed) {
    return {
      status: "refusal",
      mode: "refusal",
      root,
      explanation:
        "No .product/product.json and no repository index (.kbindex, .kbindex.json or .codemap/index.json) found — nothing to scan; zero findings. Run product-index init for a product folder or kb-index build for a repository, then scan again.",
      note: "refusal — nothing was scanned",
      candidates: [],
    };
  }
  const files = walkCode(repoRoot, "");
  const candidates = findDuplicates(files, { crossOwnerOnly: false });
  return {
    status: "ok",
    mode: "single-repository",
    root: repoRoot,
    note: "single repository, no federated search",
    candidates,
  };
}

function renderText(result) {
  if (result.status === "error") return "opportunity-scan: error — " + result.error + "\n";
  const lines = [];
  lines.push("opportunity-scan: " + result.mode + " — " + result.root);
  if (result.note) lines.push("note: " + result.note);
  if (result.mode === "federated" && result.members) {
    lines.push("members: " + result.members.join(", "));
  }
  if (result.status === "refusal") {
    lines.push("explanation: " + result.explanation);
    lines.push("candidates: 0");
    return lines.join("\n") + "\n";
  }
  lines.push("candidates: " + result.candidates.length);
  for (const c of result.candidates) {
    lines.push("- [" + c.id + "] " + c.category + " (" + c.kind + ", " + c.marker + "): " + c.hypothesis);
    lines.push("  evidence: " + c.evidence.join(", "));
  }
  return lines.join("\n") + "\n";
}

function main(argv) {
  const json = argv.includes("--json");
  const positional = argv.filter((a) => !a.startsWith("--"));
  if (positional.length > 1) {
    note("opportunity-scan: usage: node opportunity-scan.mjs [root] [--json]\n");
    process.exit(2);
  }
  scanOpportunities(positional[0] || process.cwd())
    .then((result) => {
      if (json) out(JSON.stringify(result, null, 2) + "\n");
      else out(renderText(result));
      process.exit(result.status === "error" ? 2 : 0);
    })
    .catch((error) => {
      note("opportunity-scan: " + (error && error.stack ? error.stack : error) + "\n");
      process.exit(2);
    });
}

const isCli = process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("opportunity-scan.mjs");
if (isCli) main(process.argv.slice(2));
