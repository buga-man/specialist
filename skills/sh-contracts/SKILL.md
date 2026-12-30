---
name: sh-contracts
description: Shared traceability and tracker contracts — requirement-to-test chains, tracker writes and verdict scales. Use when building traceability links, touching a project tracker, or carrying a verdict across skills.
---

# Shared contracts

This skill owns the cross-role contracts that must not be duplicated in role skills.
Choose the mode from the task; each mode has one artifact and one reference. The report contract v2 that every report-carrying skill runs — Summary / Findings / Verdict / Next actions — is [`references/report-contract.md`](references/report-contract.md).

| Mode | Trigger | Artifact |
|---|---|---|
| `traceability` | Build or maintain requirement → spec → test-case → test links | TEST-ID registry, parent links and RTM status report |
| `tracker` | Read or change a project tracker, or commit/push under an explicit command | Tracker profile, mutation record and commit/push decision |

## Traceability mode

Read [references/traceability.md](references/traceability.md) for the chain canon,
mandatory levels, parent field, DoR/no_spec rules and RTM statuses. Keep the stable
TEST-ID registry as the join between cases, tests and the registry; never invent a
second model in a role skill.

## Tracker mode

Read [references/tracker.md](references/tracker.md) for the project tracker profile,
read/write boundaries and commit/push discipline. Tracker writes and git mutations
require the user's explicit command; read-only inspection remains allowed.

## Verdict scales

Read [references/verdict-scales.md](references/verdict-scales.md) before carrying a
verdict between skills. Name the scale and its axis; do not translate words such as
`confirmed` silently between different scales.
