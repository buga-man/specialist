---
name: discovery
description: Discover what to build before any spec — brief mode turns a project idea with no repository into docs/product/brief.md and a docs-only workspace; initiatives mode turns a business goal, metric, or open question into up to seven ranked initiatives and the roadmap, and scans the observable product for improvement candidates. Use when starting a project from scratch, asking what to build next, or where to grow. Not for feature specs.
---

# Discovery

What is worth building, and in what order — before any spec exists. Pick by the
trigger:

| Mode | Trigger | Artifact |
|---|---|---|
| `brief` | a project idea with no repository or task | `docs/product/brief.md` + a docs-only workspace + the handoff |
| `initiatives` | a business goal, metric, constraint, or open question | up to seven ranked initiatives and `docs/product/roadmap.md`; an opportunity-scan hypothesis report |

## Brief mode

Apply `references/brief.md` — the interview, the brief (problem, audience, goals
and metrics, stakeholders, constraints, sources, open questions), and the
docs-only workspace setup (`references/workspace-setup.md`). Format:
`references/brief-format.md`; check with
`node "<skill-dir>/scripts/check-brief.mjs" <brief.md>`. The brief hands off to
the `initiatives` mode; it is not a spec (`brainstorm` owns that).

## Initiatives mode

Apply `references/initiatives.md` — the business question to ranked initiatives
(each an evidence-backed one-pager, never a spec) and the roadmap assembled
from them; the opportunity scan walks the observable product for improvement
candidates (`references/opportunity-scan.md`,
`node "<skill-dir>/scripts/opportunity-scan.mjs"`). Formats:
`references/initiative-format.md`, `references/roadmap-format.md`; check with
`node "<skill-dir>/scripts/roadmap-check.mjs" <roadmap.md>`.

## Boundaries

An initiative carries no acceptance criteria, no `Verify:`, no file paths, no
API, no architecture — those belong to the specs. Not for a feature spec
(`brainstorm`) or a project with a repository and a task (`dispatch` routes it).
