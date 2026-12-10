#!/usr/bin/env node
/**
 * product.mjs — the CLI of the product layer. This file is the edges; the
 * pure surface lives in lib/product-core.mjs. Commands land with the 0.62
 * plan: scan proposes the manifest (§5.5 — candidates, never auto-exclusion),
 * status speaks the member table and the reverse exclude question (§5.6 —
 * "what am I not seeing and why"); build and search land in the next tasks.
 *
 * CLI: node product.mjs <scan|status> [--project <root>] [--write] [--force]
 *      [--why <path|glob>] [--json]
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { basename, isAbsolute, join, relative } from "node:path";
import {
  MANIFEST_NAME,
  PRODUCT_DIR,
  compareCatalog,
  computeCatalog,
  excludeVerdict,
  loadCatalog,
  loadProductManifest,
  readHead,
  resolveExcludeUnion,
  resolveMembers,
  worktreeAt,
} from "./lib/product-core.mjs";

/** The §5.5 name conventions — candidates for Layer 1, never auto-exclusions:
 *  a `tmp` can be load-bearing; scan proposes, the user confirms. */
const JUNK_PATTERNS = [
  [/^_?wt-/, "worktree prefix"],
  [/-wt$/, "worktree suffix"],
  [/tmp/i, "tmp"],
  [/temp/i, "temp"],
  [/-old$/i, "old"],
  [/backup/i, "backup"],
  [/archive/i, "archive"],
  [/sandbox/i, "sandbox"],
  [/playground/i, "playground"],
  [/experiments/i, "experiments"],
  [/scouts/i, "scouts"],
  [/\d{4}-\d{2}-\d{2}$/, "date suffix"],
];

function junkTag(name) {
  for (const [re, tag] of JUNK_PATTERNS) if (re.test(name)) return tag;
  return null;
}

function hasVisibleMarkdown(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true }).some(
      (e) => e.isFile() && /\.(md|markdown)$/i.test(e.name),
    );
  } catch {
    return false;
  }
}

function cmdScan(root, flags, out) {
  const manifestPath = join(root, PRODUCT_DIR, MANIFEST_NAME);
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    out(`product scan: ${root} is not a directory`);
    return 2;
  }
  const existing = existsSync(manifestPath) ? loadProductManifest(manifestPath) : null;
  const entries = readdirSync(root, { withFileTypes: true }).filter(
    (e) => e.isDirectory() && !e.name.startsWith("."),
  );
  const proposals = [];
  const candidates = [];
  const refused = [];
  const known = new Set(existing?.members.map((m) => m.path.replace(/\\/g, "/")) ?? []);
  for (const e of entries) {
    const abs = join(root, e.name);
    if (worktreeAt(abs)) {
      refused.push([e.name, "worktree (.git is a file) — never a member"]);
      continue;
    }
    const tag = junkTag(e.name);
    const rel = e.name;
    const isRepo = existsSync(join(abs, ".git"));
    const registered = known.has(rel);
    if (tag) {
      candidates.push([rel, tag, registered]);
      continue;
    }
    if (isRepo) {
      proposals.push([rel, "repo", registered]);
      continue;
    }
    if (hasVisibleMarkdown(abs)) {
      proposals.push([rel, "docs", registered]);
      continue;
    }
    if (!registered) refused.push([rel, "no git, no markdown — left out"]);
  }
  if (existing) {
    out(`product ${existing.product} — manifest exists (${manifestPath})`);
    for (const [name, kind, registered] of proposals) {
      if (registered) out(`  = ${name} (${kind}) — registered`);
      else out(`  + ${name} (${kind}) — on disk, NOT in the manifest`);
    }
    for (const m of existing.members) {
      if (!existsSync(join(root, m.path))) out(`  ! ${m.name} — in the manifest, missing on disk`);
    }
  } else {
    out(`product ${basename(root)} — proposed manifest:`);
    for (const [name, kind] of proposals) out(`  + ${name} (${kind})`);
    if (!proposals.length) out(`  (no members found)`);
    const manifest = {
      schema: 1,
      product: basename(root),
      members: proposals.map(([name, kind]) => ({ name, path: name, kind })),
      excludes: [],
      docs: ["*.md"],
    };
    out(JSON.stringify(manifest, null, 2));
    if (flags.write) {
      mkdirSync(join(root, PRODUCT_DIR), { recursive: true });
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
      out(`written: ${manifestPath}`);
    } else {
      out(`(--write creates ${MANIFEST_NAME})`);
    }
  }
  out(`junk-named candidates — excluded until you confirm (add to manifest excludes):`);
  for (const [name, tag] of candidates) out(`  ~ ${name} — ${tag} pattern`);
  for (const [name, why] of refused) out(`  – ${name} — ${why}`);
  return 0;
}

/** The §5.6 reverse question: which layer and pattern hide this path — or is
 *  it visible. Layer 2 is read leniently from the member's `.kbindex.json`. */
function whyHidden(root, manifest, target) {
  let rel = relative(root, isAbsolute(target) ? target : join(root, target)).replace(/\\/g, "/");
  if (rel.startsWith("..") || isAbsolute(rel) || /^[a-zA-Z]:/.test(rel)) {
    return { error: `${target} is outside the product root` };
  }
  const members = resolveMembers(manifest);
  const hit = members.find((m) => rel === m.path || rel.startsWith(m.path.replace(/\\/g, "/") + "/"));
  let union;
  let memberRel = rel;
  let owner = "(root)";
  if (hit) {
    let kbindexConfig = {};
    try {
      kbindexConfig = JSON.parse(readFileSyncSafe(join(root, hit.path, ".kbindex.json")));
    } catch {
      kbindexConfig = {};
    }
    union = resolveExcludeUnion(manifest, hit, kbindexConfig);
    memberRel = rel.slice(hit.path.replace(/\\/g, "/").length + 1) || rel;
    owner = hit.name;
  } else {
    union = resolveExcludeUnion(manifest, { excludes: [] }, undefined);
  }
  return { owner, ...excludeVerdict(rel, union, { memberRel }) };
}

function readFileSyncSafe(p) {
  try {
    return readFileSync(p, "utf8");
  } catch {
    return "{}";
  }
}

function cmdStatus(root, flags, out) {
  const manifestPath = join(root, PRODUCT_DIR, MANIFEST_NAME);
  if (!existsSync(manifestPath)) {
    out(`product status: no ${MANIFEST_NAME} above ${root} — run product scan first`);
    return 2;
  }
  const manifest = loadProductManifest(manifestPath);
  if (flags.why) {
    const v = whyHidden(root, manifest, flags.why);
    if (v.error) {
      out(`why: ${v.error}`);
      return 0;
    }
    out(
      v.hidden
        ? `${flags.why} — hidden by Layer ${v.layer} (${v.kind}): "${v.pattern}" · member: ${v.owner}`
        : `${flags.why} — visible, no rule matches it · member: ${v.owner}`,
    );
    return 0;
  }
  const live = computeCatalog(root, manifest);
  const stored = loadCatalog(root);
  const diff = stored ? compareCatalog(live, stored) : null;
  if (flags.json) {
    out(JSON.stringify({ product: manifest.product, live, diff, catalogMissing: !stored }, null, 2));
    return 0;
  }
  out(`product ${manifest.product} — ${manifest.members.length} members`);
  out(`name         kind   head       docsHash  kbindex   codemap`);
  for (const member of resolveMembers(manifest)) {
    const e = live.members[member.name];
    const state = !stored
      ? "uncataloged"
      : String(stored.members?.[member.name]?.head ?? stored.members?.[member.name]?.docsHash ?? "") !==
          String(e.head ?? e.docsHash ?? "")
        ? "STALE"
        : "fresh";
    out(
      `${member.name.padEnd(12)} ${member.kind.padEnd(6)} ${(e.head ?? "—").padEnd(10)} ${(e.docsHash ?? "—").padEnd(9)} ${e.kbindex.padEnd(9)} ${e.codemap}  ${state}`,
    );
  }
  if (!stored) {
    out(`catalog: missing — product build writes it`);
  } else {
    out(
      `manifest: ${diff.manifestChanged ? "CHANGED — product build" : "current"} · ` +
        `stale heads: ${diff.staleHeads.join(", ") || "—"} · ` +
        `fingerprints moved: ${diff.fingerprintChanged.join(", ") || "—"}`,
    );
  }
  return 0;
}

function usage(out) {
  out(`usage: node product.mjs <scan|status> [--project <root>] [--write] [--force] [--why <path>] [--json]`);
  return 2;
}

function main(argv) {
  const args = argv.slice(2);
  let command = null;
  let project = process.cwd();
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--project") project = args[++i];
    else if (a === "--write") flags.write = true;
    else if (a === "--force") flags.force = true;
    else if (a === "--why") flags.why = args[++i];
    else if (a === "--json") flags.json = true;
    else if (!a.startsWith("--")) command = a;
  }
  const chunks = [];
  const out = (line) => chunks.push(line);
  let code;
  if (command === "scan") code = cmdScan(project, flags, out);
  else if (command === "status") code = cmdStatus(project, flags, out);
  else code = usage(out);
  const text = chunks.join("\n");
  if (text) {
    if (code === 0) console.log(text);
    else console.error(text);
  }
  process.exitCode = code;
}

main(process.argv);
