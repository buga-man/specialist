/**
 * product-gate — extension for pi agent and oh-my-pi (omp), twin of the Claude
 * Code Stop hook (hooks/lib/product-gate.mjs).
 *
 * The product layer's never-blocking gate: on every settle the current
 * member's stamp updates silently (members.json, atomic), and the advisory
 * lines — a manifest drift, a missing member index — surface as an
 * informational follow-up on pi (no continuation turn is triggered — this
 * gate never forces a run) and as a console line on omp. The verdicts are
 * product-gate-core.mjs — the same ones the Claude Code and Codex gates use.
 * There is no blocking verdict anywhere: no fuse, no latch, no settle budget
 * is needed, because nothing here ever forces a continuation.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { gitRoot } from "../skills/kb-index/scripts/lib/kb-fs.mjs";
import { gateVerdict } from "../hooks/lib/product-gate-core.mjs";

/** The project directory of a session: the git root of the cwd, else the cwd
 *  (the kb-gate.ts convention — a session opened in a subdirectory still finds
 *  the repo-root .product). */
function resolveProjectDir(cwd: string): string {
  return gitRoot(cwd) || cwd;
}

const OMP_ONLY_MEMBERS = [
  "registerLinkScheme",
  "registerReloadHook",
  "registerCommand",
];

export default function (pi: ExtensionAPI) {
  const isOmp = OMP_ONLY_MEMBERS.some(
    (member) => typeof (pi as unknown as Record<string, unknown>)[member] === "function",
  );

  if (isOmp) {
    // omp: session_stop — the advisory goes to the console, the stamp updates
    // silently; the handler always allows the settle (returns undefined).
    const omp = pi as ExtensionAPI & {
      on(
        name: "session_stop",
        handler: (
          event: { stop_hook_active: boolean; signal: AbortSignal },
          ctx: { cwd: string },
        ) => undefined,
      ): void;
    };
    omp.on("session_stop", async (_event, ctx) => {
      try {
        const projectDir = resolveProjectDir(ctx.cwd);
        const { lines } = gateVerdict(projectDir);
        if (lines.length) console.error(lines.join("\n"));
      } catch {
        /* fail-safe: silence over noise */
      }
    });
    return;
  }

  // pi: agent_settled — the advisory rides as a displayed follow-up message
  // without triggerTurn: nothing here starts a continuation run.
  pi.on("agent_settled", async (_event, ctx) => {
    try {
      const projectDir = resolveProjectDir(ctx.cwd);
      const { lines } = gateVerdict(projectDir);
      if (!lines.length) return;
      await pi.sendMessage(
        {
          customType: "product-gate",
          content: lines.join("\n"),
          display: true,
        },
        { deliverAs: "followUp", triggerTurn: false },
      );
    } catch {
      /* fail-safe: silence over noise */
    }
  });
}
