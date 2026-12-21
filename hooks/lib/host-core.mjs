/**
 * host-core.mjs — the host-fork detection shared by the pi/omp extension adapters.
 *
 * pi and oh-my-pi (omp) load the same extension tree; the fork marks its
 * ExtensionAPI with registration members that pi does not carry, so the presence
 * of any one of them tells the two apart. The set below is the union of the
 * members the two gate extensions used to probe separately — one set, one
 * verdict. Two probe sets were two answers for the same host: an omp that
 * carried only the members of one set read as "omp" for one extension and as
 * "pi" for the other, and the gate that mis-classified the host ran the wrong
 * wiring — a gate that never fires.
 *
 * Every member is an omp-only registration member ("register*"), so a host that
 * carries any one of them as a function is omp. The failure direction is deliberate
 * and
 * silent: a future pi that grows one of these members would be read as omp and
 * the extensions would take the omp wiring and go inert there; an omp that
 * drops all of them reads as pi and the gate goes quiet. Silence, never a wrong
 * block — the standing fail-safe of this repository.
 *
 * Consumers: extensions/kb-gate.ts, extensions/product-gate.ts.
 * Fail-safe: an API that carries no member of the set reads as pi (the plain
 * wiring), and a missing or broken API reads as pi as well — "I know nothing"
 * takes the wiring every host understands.
 */

/** The omp-only members of the ExtensionAPI — the probe set (the union of the
 *  sets the two gate extensions carried before). */
export const OMP_ONLY_MEMBERS = [
  "registerLinkScheme",
  "registerTodoBackend",
  "registerComposerShape",
  "registerFileWriteFallback",
  "registerTranscriptPresenter",
  "registerReloadHook",
  // NOT "registerCommand": it is a member of plain pi's ExtensionAPI too
  // (pi.registerCommand(name, options) — the documented slash-command registration),
  // so probing it read every pi session as omp and both gate extensions took the
  // omp wiring there: kb-gate and product-gate never fired on pi.
];

/**
 * Is this the omp fork? True when the ExtensionAPI carries any one member of
 * the probe set — the member's presence is the signal, not its kind. The members
 * are registration functions, so a member that is present but not callable (a
 * flag, a null) does not flip the host: this is the very check both gate
 * extensions used before they shared it.
 *
 * @param {object} api — the host's ExtensionAPI.
 * @returns {boolean} true for omp, false for pi (and for an API that carries
 *   none of the members — "I know nothing" reads as the plain wiring).
 */
export function isOmpHost(api) {
  if (!api || typeof api !== "object") return false;
  return OMP_ONLY_MEMBERS.some((member) => typeof api[member] === "function");
}
