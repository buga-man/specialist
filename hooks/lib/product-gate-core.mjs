/**
 * product-gate-core.mjs — the verdicts of the never-blocking Stop gate of the
 * product layer (design §9.2). A member session's stamp updates silently
 * (derived, atomic — the self-healing answer to interleaved Stops); a manifest
 * drift and a missing member index produce one advisory line each; everything
 * else stays silent. There is no blocking verdict in this file — the gate
 * never refuses a stop, and a corrupt catalog takes the rebuild path in
 * silence. The adapters (product-gate.mjs, product-gate-codex.mjs,
 * extensions/product-gate.ts) carry no message text of their own.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  compareCatalog,
  computeCatalog,
  loadCatalog,
  loadProductManifest,
  resolveMembers,
  updateMemberStamp,
  walkUp,
} from "../../skills/product-index/scripts/lib/product-core.mjs";

const slash = (p) => String(p).replace(/\\/g, "/");
const norm = (p) => slash(p).toLowerCase();

/** The member a session belongs to, or null.
 *
 *  The session's directories are matched exactly first: two members may differ only
 *  by case on a case-sensitive filesystem, and the lower-cased comparison picked the
 *  first one — the wrong member got the stamp and the advisory. The case-insensitive
 *  pass is the fallback Windows and macOS need. The session's own cwd counts beside
 *  the project directory: a `kind: "docs"` member inside the product's git root is a
 *  member of its own, while the resolved project directory is the git root above it. */
export function findMember(members, dirs) {
  const paths = (dirs ?? []).filter(Boolean).map(slash);
  const under = (path, base) => path === base || path.startsWith(base + "/");
  // The most specific member wins: a `kind: "docs"` member nested in a repo member is
  // the member the session is in, whatever order the manifest lists them in.
  const deepest = (list) =>
    list.reduce((best, m) => (!best || slash(m.absPath).length > slash(best.absPath).length ? m : best), null);
  const exact = members.filter((m) => paths.some((p) => under(p, slash(m.absPath))));
  if (exact.length) return deepest(exact);
  return deepest(members.filter((m) => paths.some((p) => under(norm(p), norm(m.absPath)))));
}

/** The verdict: `{ lines: [...] }` — empty lines mean silence. Never throws
 *  for the states it inspects; every failure mode degrades to silence or to
 *  the advisory it was already producing. */
export function gateVerdict(projectDir, sessionCwd) {
  const root = walkUp(projectDir);
  if (!root) return { lines: [] };
  let manifest;
  try {
    manifest = loadProductManifest(join(root, ".product", "product.json"));
  } catch {
    return { lines: [] }; // a corrupt manifest is scan/build's business
  }
  const member = findMember(resolveMembers(manifest), [projectDir, sessionCwd]);
  if (!member) return { lines: [] }; // foreign members are never scanned at Stop
  const lines = [];
  if (!existsSync(join(member.absPath, ".kbindex"))) {
    lines.push(
      `product-gate: ${member.name} не собран — product build (обязательно перед продуктовым поиском)`,
    );
  }
  const stored = loadCatalog(root);
  if (stored) {
    let diff = null;
    try {
      diff = compareCatalog(computeCatalog(root, manifest), stored);
    } catch {
      diff = null;
    }
    if (diff?.manifestChanged) {
      lines.push("product-gate: манифест менялся — product build (желательно)");
    }
  }
  try {
    updateMemberStamp(root, member.name);
  } catch {
    // the stamp is derived and self-healing — silence over noise
  }
  return { lines };
}
