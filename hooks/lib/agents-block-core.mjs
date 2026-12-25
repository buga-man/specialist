/**
 * agents-block-core.mjs — the SessionStart state of the AGENTS.md managed block.
 *
 * The decision lives here, the adapters stay thin: read the repository root's
 * AGENTS.md (when it exists) and map blockState() onto at most one reminder line.
 * No file and a fresh block are silent; an absent block carries the framework's
 * rule as the session-start line — the only carrier when the owner declined the
 * block; a stale block is reported, never fixed — the owner decides. Fail-safe:
 * any read error means silence, a reminder must never break the session.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { blockState } from "./managed-block.mjs";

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
    return "specialist: AGENTS.md has no managed block, so the documentation graph rule is not loaded — with your consent add it: node hooks/lib/managed-block.mjs apply AGENTS.md (or run the bootstrap skill)";
  }
  return "specialist: the AGENTS.md managed block is stale — the owner decides on refresh: node hooks/lib/managed-block.mjs report AGENTS.md";
}
