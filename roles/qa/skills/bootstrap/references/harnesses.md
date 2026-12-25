# Harness-aware bootstrap

Choose the target harness before proposing context, rule or agent-profile changes. If the
current host is known, recommend it; do not generate parallel configurations for hosts the
user does not use.

## OMP

- Use `AGENTS.md` as the single context-file name at the root and at deliberately scoped
  directories. Verify discovery from each intended working directory with
  `omp render-system`; startup scope is not dynamic file-access routing.
- Keep global safety invariants reachable from child-directory sessions. Do not assume a
  child context automatically includes the workspace root's context.
- Keep host configuration in OMP's native configuration layers and agent definitions.
  Agent frontmatter can narrow `model`, `tools`, `mcp`, `skills` and `memory`. Canonical
  plugin profiles live in `omp/agents/` and are installed with
  `bash scripts/install-omp-agents.sh`; a root-level `agents/` directory would leak them to
  Claude Code/ZCode.
- Subagents exclude `AGENTS.md`, but inherit the parent's rules and, unless narrowed, skills
  and MCP. Set `skills: []`, `mcp: none` and `memory: false` for narrow artifact-driven work;
  add back only what the mission needs.
- Tool/model changes apply to a new session or spawn, not retroactively to a running one.

## pi

- Use one root `AGENTS.md` plus an explicit task-to-rules router and `.pi` settings. Do not
  assume nested context discovery.
- Keep the same canonical content ownership as OMP, but use pi's native link/filter layer.
  Do not create an OMP-only agent definition and claim that pi inherits it.

## Other hosts

TODO: add and verify native branches for Zed, Claude Code, Codex and OpenCode when a user
requests them. Until then, report them as unimplemented; do not infer their context,
subagent or tool-scoping semantics from OMP or pi.

## Legacy context cleanup

The framework's own block is offered for `AGENTS.md` only, appended with the user's consent,
inside `<!-- specialist:start -->` … `<!-- specialist:end -->`; `CLAUDE.md` gets a pointer, never a copy.

For a target that standardizes on `AGENTS.md`, inventory `CLAUDE.md` and other legacy context
files in the reconciliation table. Port unique content first, update links, and verify fresh
sessions from every supported working directory. Delete the legacy file only after explicit
approval of that verified cutover. The bootstrap itself never deletes sources during survey
or pilot.
