## 3. Triage — what to do with each cluster

The report is a dated copy of **this** run. The live cluster status lives in the
cluster card (`docs/qa/clusters/`) — one copy of the status. Do not copy cluster
bodies back into the report "for convenience" and **never** open a "New findings
<date>" pocket in any summary or index: it never gets updated, starts contradicting
the cards, and diverges from the real status — a classic drift.

Card rules — `triage` (run mode); the "is this a requirements question?" gate —
`triage` (failure mode). Placement decides which entity to touch and hands over to the
owning skill; it writes nothing itself.

### 3.1 Where what lives (one copy of the status)

| What | Where | Not in |
|---|---|---|
| The recap of **this** run (numbers, diff, the cluster list, what is new) | the analysis report (+ junit beside) | summaries, cards |
| The live status of a cluster (frontmatter, N fail) | the cluster card | the report, dated pockets |
| The summary and the plan (rewritten for this run) | the project's summary file, if the user keeps one | cluster tables, recaps |
| The cluster body + work items + evidence | `docs/qa/clusters/C<N>.md` | copies in the report |
| A closed cluster | `status: closed` + the closure paragraph in the card | stale open rows |
| A question to the requirement owner | a question file + a registry row | the full question text in the card or the registry |
| A deferral candidate (the finding does not block the goal) | the deferral table of the analysis report | cards — until the user decides |

### 3.2 What to check before writing a status

1. The environment — if a live re-pass is needed, bring up/check the surroundings the
   way the project does; an expired token → refresh. Not the whole suite.
2. Does the cluster already exist: match the signature against the cards and the run
   report history. Never spawn a second ID for the same root.
3. One ID = one root (one fix/decision). A mechanical bucket (matched by error text)
   is a blank: a mix of roots in one cluster — **split it**.
4. No new questions while the question registry is paused by the user — but still
   place the cluster.
5. The `triage` (failure mode) gate: a question only when the root is a requirement, a
   scope boundary, or a canon clash — with a source and a concrete scenario.
   A prototype smoke / a parent outside the chain / no scenario — not a question.

### 3.3 Situation → card status

New clusters first, then the ones that lived only in a report. Re-confirmed old ones —
update N fail in the card; do not rewrite the card from scratch.

| Situation | Card status | Also |
|---|---|---|
| QA fixes it itself (locator, POM, seed helper, automation) — no external blocker | `wip` | a live spot run of a representative test |
| The requirement is unresolved and the gate passed | `blocked-on-answer` | the question goes out through `triage` (failure mode) |
| The gate did not pass, but a QA fix exists | `wip` | do not disguise it as a question |
| A product bug, the requirement is clear, waiting on dev | `blocked-on-fix` | a tracker write only on the user's command (`sh-contracts`) |
| The finding **does not block the goal** (a secondary scenario, part of a non-key AC, UX/text without function loss, doc debt, adjacent new scope) | `deferral-candidate` | a row in the run's deferral table — the residual risk and the workaround are mandatory; the user decides; internal QA debt is not this row |
| The test case is stale / models a wrong UI (controls absent by design, a precondition that cannot exist) | `tc-review` | first make sure it is not a missing feature — grep the code + a live UI check |
| The screen/API/integration is not built | `wait-implementation` | a code grep + a live 404/missing-UI beat a hypothesis |
| N fail = 0 and holding (or a false bucket) | `closed` | the closure paragraph in the card; never delete the card |
| The same root as an already-closed cluster | do not reopen the old one | the ID rules of `triage` (run mode) "A new cluster" |
| The root is unclear, a live re-pass is unavailable | `untriaged`, the note "suspicion" | the card gets a body when there is something to extract (root + work items); say in the chat — the triage is **not** closed |
| A side finding outside this run's scope | do not bloat this report | one line in the relevant cluster, or "next pass" — never a new dated pocket |

A live re-pass (new clusters / first placements / a card contradicting the report) —
spot runs the way the project runs its tests, not the whole suite. Run evidence +
product code + a live run are different sources (the analysis' grading, §2).

The card update happens **in the same session** as the report. Never leave a cluster
only in the report text "to place later".

### 3.4 Step 3 is not done until

- every new or status-changed cluster has its card updated (or an explicit
  "report-only, no card yet" note);
- there is no "New findings…" pocket and no duplicated cluster body anywhere;
- closed clusters carry `status: closed` + the closure paragraph;
- mixed roots are split; no open work item hangs on a closed cluster;
- for every non-blocking finding — a row in the deferral table with the status
  `deferral-candidate` (no user decision yet); the decision itself belongs to the user;
- new cards follow the template ("Summary" first, evidence with "In plain words");
- in the chat — which clusters are new, where they landed, which are
  `blocked-on-answer` / `wait-implementation`, which were not re-passed live.
