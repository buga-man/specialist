## 3. Triage — what to do with each cluster

The report is a dated copy of **this** run. The live cluster status lives in the
cluster card (`docs/qa/clusters/`) — one copy of the status. Do not copy cluster
bodies back into the report "for convenience" and **never** open a "New findings
<date>" pocket in any summary or index: it never gets updated, starts contradicting
the cards, and diverges from the real status — a classic drift.

Card rules — `qa-fail-cluster`; the step order — `qa-test-run-triage`; the
"is this a requirements question?" gate — `qa-failure-triage`.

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
5. The `qa-failure-triage` gate: a question only when the root is a requirement, a
   scope boundary, or a canon clash — with a source and a concrete scenario.
   A prototype smoke / a parent outside the chain / no scenario — not a question.

### 3.3 Situation → action (after the report, for every cluster)

The analysis names the situation and its evidence; **the mapping to a card status
belongs to `qa-test-run-triage`** — its placement reference carries the situation →
card status table and the rules around it. The analysis never writes the card status:
it hands the situation over, and the triage decides where the outcome lives.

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
