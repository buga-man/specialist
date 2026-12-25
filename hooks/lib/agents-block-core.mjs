/**
 * agents-block-core.mjs — the SessionStart state of the AGENTS.md managed block.
 *
 * The decision lives here, the adapters stay thin: read the repository root's
 * AGENTS.md (when it exists) and map blockState() onto at most one reminder line.
 * No file and a fresh block are silent; an absent block carries the framework's
 * rule as the session-start line — the only carrier when the owner declined the
 * block; a stale block is reported, never fixed — the owner decides. Fail-safe:
 * any read error means silence, a reminder must never break the session.
 *
 * The line is addressed to the session but the decision belongs to the repository
 * owner: it asks for the owner's consent, never reads as permission to write into
 * the owner's file. The command it names is anchored at this module's own location
 * (the plugin path), so it runs from any consumer repository; an own-words rule is
 * an overlap (apply refuses, the rule is already there) and repeated or out-of-order
 * markers are routed to the command that explains them (apply's refusal), not report.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { blockState, hasMalformedMarkers, hasRelationsGuidance } from "./managed-block.mjs";

/** This CLI, plugin-anchored: a consumer repository has no hooks/lib of its own. */
const CLI = fileURLToPath(new URL("./managed-block.mjs", import.meta.url)).replace(/\\/g, "/");

/** One context line for SessionStart, or null when there is nothing to say. */
export function agentsBlockReminder(dir) {
  let text;
  try {
    const file = join(String(dir), "AGENTS.md");
    if (!existsSync(file)) return null;
    text = readFileSync(file, "utf8");
  } catch {
    return null;
  }
  const state = blockState(text);
  if (state === "fresh") return null;
  if (state === "absent") {
    if (hasRelationsGuidance(text)) {
      return `specialist: AGENTS.md already states the documentation graph rule in its own words — no managed block is added (overlap), and the repository owner decides: node "${CLI}" report AGENTS.md`;
    }
    return `specialist: AGENTS.md has no managed block, so the documentation graph rule is not loaded — only the repository owner decides whether to add it (ask the owner for consent): node "${CLI}" apply AGENTS.md (or run the bootstrap skill)`;
  }
  if (hasMalformedMarkers(text)) {
    return `specialist: the AGENTS.md managed block is stale — the markers are repeated or out of order, nothing is guessed; the repository owner decides: node "${CLI}" apply AGENTS.md refuses with the reason and writes nothing`;
  }
  return `specialist: the AGENTS.md managed block is stale — the repository owner decides on refresh: node "${CLI}" report AGENTS.md`;
}
