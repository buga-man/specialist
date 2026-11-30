/**
 * omp-only slash command /role-architect — the specialist architect role as a native
 * omp command. Wired only through the package.json "omp" key's commands list: no other
 * host's manifest references this file, and no other host scans omp/commands.
 *
 * The handler returns a string — omp sends it as the user prompt and the turn starts.
 * The text routes into the role-architect skill: the skill stays the single source of
 * the role protocol, the command is only the entry bell.
 */
export default function () {
  return {
    name: "role-architect",
    description: "Specialist: switch to the architect role (system spec → decomposition → decisions)",
    execute() {
      return (
        "Load the specialist `role-architect` skill and run it now: adopt the architect " +
        "role for this session. The slash command is the user's explicit consent to " +
        "switch (the dispatch protocol) — if work is already in flight in another role, " +
        "wrap up and record the handover first. Then start the architect protocol: turn " +
        "the business spec into the system truth — the implementation spec, the " +
        "per-repository specs, and the decision records — and stay in the role until " +
        "the user switches again."
      );
    },
  };
}
