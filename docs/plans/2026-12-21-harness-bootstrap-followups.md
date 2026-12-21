---
id: harness-bootstrap-followups
children: []
status: draft
last-updated: 2026-12-21
---

# Harness bootstrap follow-ups

## Tasks

### Task 1: Additional harness branches
- Files: `skills/bootstrap/SKILL.md`, `skills/bootstrap/references/harnesses.md`, `docs/skills.md`, `README.md`
- Add verified native context/rule and subagent-profile branches for Zed, Claude Code, Codex and OpenCode.
- Verify: render or inspect a fresh session for each host; no branch claims support from another host's semantics.
- TODO: implement only when that host is requested; OMP and pi are the current supported branches.

### Task 2: Unified OMP context cutover

- Files: target repository `AGENTS.md` files, OMP native configuration, verified legacy context files
- Port unique legacy `CLAUDE.md`/other context content into scoped `AGENTS.md`, split always-on rules into core plus task/folder routes, then remove the verified legacy files.
- Verify: fresh OMP sessions from every supported working directory resolve the intended `AGENTS.md` and no legacy context; safety invariants and required workflows remain available.
- TODO: execute separately in the target repository after its content mapping and deletion approval; do not delete sources in the plugin repository.
