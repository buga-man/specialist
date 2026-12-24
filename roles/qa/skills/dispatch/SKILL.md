---
name: dispatch
description: The framework entry point — classify a task by role (analyst, architect, developer, writer, QA/reviewer) and enter the right pack; route the task to its stage skill, switch packs only with explicit user consent, and delegate read-only fan-out through scouts. Use when the role is unclear.
---

# Dispatch router

Classify the task first, then choose the pack and the stage skill from the
[pipeline map](references/map.md). The map carries the detailed pipeline and relay
artifacts; do not duplicate it here.

| Task | Pack |
|---|---|
| Business discovery, requirements, product decisions | analyst |
| System truth, architecture, API contracts | architect |
| Implementation, fixes, refactors, conventions | dev |
| Delivery records and documentation | writer |
| Acceptance, test design, review and triage | qa |
| Outside the framework | do the work without a role skill |

Switch packs only with the user's explicit consent; otherwise stay in the current
pack and record any hand-off artifact. For independent read-only recon, use `scouts`
under its explicit-grant protocol. Every scout starts with a fresh context.

When a session starts with no role and the repository holds a documentation index,
read the graph before answering how documents relate: `kb.mjs related <path>` and the
document's `## Related` block — typed edges with one-line reasons, not guesses.
