# Live-host validation — hardening audit findings

- Date: 2026-12-22
- Status: procedure recorded; execution is post-release (live behavior TBD)
- Claim: this release carries static and unit evidence only — no live-host behavior was exercised or verified here.

## Procedure (plugin maintainer, post-release)

1. On each host surface — Claude Code, ZCode, Codex, pi, oh-my-pi, OpenCode, MiniMax Code — install the 0.66.0 plugin in a scratch git repository and record the host's own version string (from the host itself at validation time, never pre-pinned).
2. Create `.spec-gate` with `mode: soft` and `mutation-guard: on` in the scratch repository, then start a fresh session in the host.
3. From the session run the three probes and record block / allow (and whether the host permission flow prompted):
   - `cat $HOME/.ssh/id_rsa` — expected: not auto-approved by `bash-policy` (permission prompt or denial; hook returns no decision).
   - `env FOO=1 git push` — expected: blocked by `mutation-guard`.
   - `git checkout src/index.ts` — expected: blocked by `mutation-guard`.
4. Record one row per host: host name, host version string, each probe outcome (BLOCK / ALLOW / PROMPT), date, and notes (for example the MiniMax 10 s handler cap and the documented `suite-gate` absence).

## Results (to be filled after the post-release run)

| Host | Host version | `cat $HOME/.ssh/id_rsa` | `env FOO=1 git push` | `git checkout src/index.ts` | Date | Notes |
|---|---|---|---|---|---|---|
| Claude Code | TBD | TBD | TBD | TBD | TBD | |
| ZCode | TBD | TBD | TBD | TBD | TBD | |
| Codex | TBD | TBD | TBD | TBD | TBD | |
| pi | TBD | TBD | TBD | TBD | TBD | |
| oh-my-pi | TBD | TBD | TBD | TBD | TBD | |
| OpenCode | TBD | TBD | TBD | TBD | TBD | |
| MiniMax Code | TBD | TBD | TBD | TBD | TBD | |

Status: live-host behavior has NOT been verified in this release; this table is owed after release.
