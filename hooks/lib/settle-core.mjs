/**
 * settle-core.mjs — the decisions the extension gates make at the settle boundary.
 *
 * The settle boundary is spelled differently per host (omp is a pi fork):
 *
 *   - omp — session_stop: the blocking stop hook. A { decision: "block", reason }
 *     return refuses the settle; the event carries stop_hook_active (true exactly
 *     on the settle that follows a hook-forced continuation) and the settle's
 *     abort signal. The gate spends a budget of two consecutive blocks per chain
 *     (the first refusal plus one retry for the rebuild) and goes silent after.
 *   - pi — agent_settled: notification-only. The gate forces one continuation with
 *     a follow-up message and skips the settle that follows it; an aborted run is
 *     never continued.
 *
 * This file owns those "do not loop" decisions as pure transitions over the event
 * flags and the current counter; the adapters keep only the state and the host
 * protocol. The verdicts stay where they were: kb-gate-core.mjs (the block text)
 * and product-gate-core.mjs (the advisory lines).
 *
 * Consumers: extensions/kb-gate.ts, extensions/product-gate.ts.
 * Fail-safe: every transition is pure — silence over a wrong block, and an
 * aborted settle is never continued.
 */

/** The settle budget: consecutive blocks per continuation chain (the first
 *  refusal plus one retry — the block names the digest refresh and the rebuild
 *  together, so one continuation can finish both). */
export const SETTLE_BUDGET = 2;

/**
 * omp — the settle fuse, first half: may this settle spend a block?
 *
 * The host's own fuse (stop_hook_active) marks the chain, the abort signal ends
 * it, and a fresh settle (the flag false) starts a new one. The returned counter
 * is what the chain carries from here on.
 *
 * @param {{ aborted?: boolean, stopHookActive?: boolean, chainBlocks?: number, budget?: number }} state
 * @returns {{ mayBlock: boolean, chainBlocks: number }}
 */
export function ompSettleGate({
  aborted = false,
  stopHookActive = false,
  chainBlocks = 0,
  budget = SETTLE_BUDGET,
} = {}) {
  if (aborted) return { mayBlock: false, chainBlocks: 0 }; // an abort ends the chain
  if (!stopHookActive) return { mayBlock: true, chainBlocks: 0 }; // a fresh settle: a new chain
  if (chainBlocks >= budget) return { mayBlock: false, chainBlocks }; // the budget is spent — silence
  return { mayBlock: true, chainBlocks };
}

/**
 * omp — the settle fuse, second half: the verdict arrived.
 *
 * A refusal spends one block of the chain; a settle with nothing to say spends
 * none.
 *
 * @param {{ chainBlocks?: number, message?: string | null }} state
 * @returns {{ action: "block", reason: string, chainBlocks: number }
 *   | { action: "silent", reason: null, chainBlocks: number }}
 */
export function ompSettleVerdict({ chainBlocks = 0, message = null } = {}) {
  if (!message) return { action: "silent", reason: null, chainBlocks };
  return { action: "block", reason: message, chainBlocks: chainBlocks + 1 };
}

/**
 * pi — the continuation latch, first half: may this settle force a continuation?
 *
 * The settle right after a forced continuation is skipped (that is the latch the
 * pi wiring keeps — pi names no stop_hook_active here), and an aborted run is
 * never continued. Either way the latch is cleared for the next settle.
 *
 * @param {{ continuing?: boolean, aborted?: boolean }} state
 * @returns {{ mayContinue: boolean, continuing: boolean }}
 */
export function piSettleGate({ continuing = false, aborted = false } = {}) {
  if (continuing || aborted) return { mayContinue: false, continuing: false };
  return { mayContinue: true, continuing: false };
}

/**
 * pi — the continuation latch, second half: the verdict arrived.
 *
 * A message to deliver forces one continuation and arms the latch for the next
 * settle; nothing to say leaves the latch clear.
 *
 * @param {{ message?: string | null }} state
 * @returns {{ action: "continue", reason: string, continuing: true }
 *   | { action: "silent", reason: null, continuing: false }}
 */
export function piSettleVerdict({ message = null } = {}) {
  if (!message) return { action: "silent", reason: null, continuing: false };
  return { action: "continue", reason: message, continuing: true };
}

/**
 * The advisory of the never-blocking gate: the lines to speak, or silence.
 *
 * @param {string[]} lines — the advisory lines of the product gate.
 * @returns {{ action: "advise", text: string } | { action: "silent", text: null }}
 */
export function advisoryVerdict(lines) {
  const list = Array.isArray(lines) ? lines.filter((line) => typeof line === "string" && line.length) : [];
  if (!list.length) return { action: "silent", text: null };
  return { action: "advise", text: list.join("\n") };
}
