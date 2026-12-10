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

const norm = (p) => p.replace(/\\/g, "/").toLowerCase();

/** The verdict: `{ lines: [...] }` — empty lines mean silence. Never throws
 *  for the states it inspects; every failure mode degrades to silence or to
 *  the advisory it was already producing. */
export function gateVerdict(projectDir) {
  const root = walkUp(projectDir);
  if (!root) return { lines: [] };
  let manifest;
  try {
    manifest = loadProductManifest(join(root, ".product", "product.json"));
  } catch {
    return { lines: [] }; // a corrupt manifest is scan/build's business
  }
  const here = norm(projectDir);
  const member = resolveMembers(manifest).find(
    (m) => here === norm(m.absPath) || here.startsWith(norm(m.absPath) + "/"),
  );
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
