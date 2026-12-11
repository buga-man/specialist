# Placement — where a run's outcome lives

The mapping from a cluster's situation to the card status it carries, and the rules
around it. The **analysis** — clustering, grading, the dated report — belongs to
`qa-analyze-test-run`; this file is the placement side of the handover: the triage
decides which entity to touch and hands over to the owning skill —
`qa-fail-cluster` writes the card, `qa-requirement-questions` writes the question,
`qa-bug-ticket-creator` writes the ticket. This skill writes nothing itself.

## Situation → card status

New clusters first, then the ones that lived only in a report. Re-confirmed old
ones — update N fail in the card; do not rewrite the card from scratch.

| Situation | Card status | Also |
|---|---|---|
| QA fixes it itself (locator, POM, seed helper, automation) — no external blocker | `wip` | a live spot run of a representative test |
| The requirement is unresolved and the gate passed | `blocked-on-answer` | the question goes out through `qa-requirement-questions` |
| The gate did not pass, but a QA fix exists | `wip` | do not disguise it as a question |
| A product bug, the requirement is clear, waiting on dev | `blocked-on-fix` | a tracker write only on the user's command (`sh-tracker`) |
| The finding **does not block the goal** (a secondary scenario, part of a non-key AC, UX/text without function loss, doc debt, adjacent new scope) | `deferral-candidate` | a row in the run's deferral table — the residual risk and the workaround are mandatory; the user decides; internal QA debt is not this row |
| The test case is stale / models a wrong UI (controls absent by design, a precondition that cannot exist) | `tc-review` | first make sure it is not a missing feature — grep the code + a live UI check |
| The screen/API/integration is not built | `wait-implementation` | a code grep + a live 404/missing-UI beat a hypothesis |
| N fail = 0 and holding (or a false bucket) | `closed` | the closure paragraph in the card; never delete the card |
| The same root as an already-closed cluster | do not reopen the old one | the ID rules of `qa-fail-cluster` "A new cluster" |
| The root is unclear, a live re-pass is unavailable | `untriaged`, the note "suspicion" | the card gets a body when there is something to extract (root + work items); say in the chat — the triage is **not** closed |
| A side finding outside this run's scope | do not bloat this report | one line in the relevant cluster, or "next pass" — never a new dated pocket |

A live re-pass (new clusters / first placements / a card contradicting the report) —
spot runs the way the project runs its tests, not the whole suite. Run evidence +
product code + a live run are different sources (the analysis' grading, §2).

The card update happens **in the same session** as the report. Never leave a cluster
only in the report text "to place later".
