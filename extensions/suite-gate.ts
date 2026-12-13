/**
 * suite-gate — pi extension, twin of the Claude Code hook (hooks/lib/suite-gate.mjs).
 *
 * `git commit` → the project's test command from `.suite-gate` (first line is the
 * command); a non-zero exit blocks the tool call. Opt-in: no file, empty, or "off" —
 * pass-through. No staged changes / green suite / spawn error / timeout → pass-through
 * (fail-safe: the hook never blocks legitimate work).
 */
import { isToolCallEventType, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawnSync } from "node:child_process";
import { checkGitCommit } from "../hooks/lib/suite-core.mjs";
import { gitRoot } from "../skills/kb-index/scripts/lib/kb-fs.mjs";

/** pi.exec's result in the runner contract the cores expect. `killed` is true whenever
 *  pi terminated the command (timeout, abort, maxBuffer) and the code then reads
 *  128 + signal — uncertainty, not a red suite, so it becomes null (the fail-safe
 *  the core already has). */
const toRunner = (r: any) => ({
  code: r?.killed ? null : (r?.code ?? null),
  stdout: r?.stdout ?? "",
  stderr: r?.stderr ?? "",
});

export default function (pi: ExtensionAPI) {
  pi.on("tool_call", async (event, ctx) => {
    try {
      if (!isToolCallEventType("bash", event)) return;
      const command = String((event.input as { command?: string } | undefined)?.command || "");
      if (!command) return;
      // The session cwd may be a subdirectory, .suite-gate lives at the repository root —
      // the same resolution as spec-gate.ts (no host-declared project variable on pi).
      const projectDir = gitRoot(ctx.cwd) || ctx.cwd;
      // The .suite-gate line is a shell command line, not argv — the platform shell
      // sorts out quoting and `&&`. On POSIX that is /bin/sh through pi.exec. On
      // Windows pi.exec runs without a shell and cmd.exe cannot take the line as an
      // argv element: its quotes break, the command does not run at all and exits 0,
      // so a red suite passed the commit. There the line goes through the platform
      // shell directly, the same shape hook-kit's runShell uses.
      const runShell = (line: string, opts: Record<string, unknown>) => {
        if (process.platform !== "win32") return pi.exec("/bin/sh", ["-c", line], opts).then(toRunner);
        const r = spawnSync(String(line), {
          maxBuffer: 64 * 1024 * 1024,
          ...opts,
          shell: true,
          encoding: "utf8",
          windowsHide: true,
        } as never);
        return { code: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
      };
      const result = await checkGitCommit({
        projectDir,
        command,
        run: (cmd, args, opts) => pi.exec(cmd, args, opts).then(toRunner),
        runShell,
      });
      if (result) {
        return { block: true, reason: result.reason };
      }
    } catch {
      /* fail-safe: never block on hook errors */
    }
  });
}
