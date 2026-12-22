## 2. The analysis report

The report file is dated (`docs/qa/runs/YYYY-MM-DD-<label>-analysis.md`). **Keep the
junit beside it** — if the project has an auto-archive, it has already done it; if
not, copy it manually. Take the report timestamp from the junit file; never invent a
new one. Do not delete the original junit during the analysis.

Accumulative artifacts (regression, trend, flaky notes, risk registers) are
cross-run, never per-sprint folders; run-bound artifacts (the analysis, a manual
re-pass protocol) are dated. Live documents (a project summary, a coverage file) are
one file without a date, rewritten; history lives in an append-only source (a run
journal), not in dated copies of a render.

Do not add new analyses to any YAML `related:` lists of live files and do not append
them to catalogs as lists — the dated report under `docs/qa/runs/` is the entry point.
The only exception — a new artifact type → one line in the project's catalog, if the
user keeps one.

## The report skeleton

The report is a Report-class artifact: the report core (report contract v2 —
`sh-contracts`'s `references/report-contract.md`) is its fixed skeleton, and the numbered rules below carry
each slot's content. Domain sections live in two zones only: the slice and the
clusters between Summary and Findings (the context zone), the risks between Verdict
and Next actions (the impact zone).

Report core: Summary / Findings / Verdict / Next actions.

## Summary

1. Totals — collected / passed / failed / error / skipped / duration; **pass rate** =
   `P/(P+F+E)`; the launched share = `(P+F+E)/Collected`. Never call the pass rate
   "execution" or "% done" — it is the pass rate, not the launched share.
   Comparison with the previous slice, if one exists — added/removed + a status
   transition matrix instead of hand-matching two junit files.

   **Run suitability.** Split the outcomes into the project's skip classes — ask the
   user for them on first analysis; the generic default set is: a missing feature
   (not implemented yet), an unready story, environment/external conditions, a test
   case queued for rewrite, and real reds. Suitability = **reds / (reds + pass)**;
   an accepted deferral counts into neither reds nor pass. Every skip class comes
   from skip reason labels in the junit — not from a guess.

## The slice and the clusters — the context zone

2. The slice by domain/directory — the project's own grouping, if the user names one.
3. Clusters **by root, not by symptom**. The tool's mechanical grouping is a starting
   point, not the final list — it groups by error text; merging and splitting by root
   is the agent's call. One cluster ID (C1, C2, …) = one fix/decision; the ID catalog
   is shared with the cluster cards and the question registry — never spawn parallel
   IDs for one root. Root types: product bug / test automation (selector, wait) /
   test data / environment / scope gap (no screen, no API) / prototype-vs-spec
   divergence.

   **The second axis — goal impact** (`triage` (failure mode)): `blocking` /
   `deferral-candidate` / `deferred-accepted` / `deferral-rejected` /
   `not-applicable`. The root type and the goal impact are independent. In a
   standalone regression analysis the agent
   **does not accept** a deferral — it only formulates the candidate.

   For a cluster with a requirements question: the top source file + section +
   **the concrete source scenario** + the quote (the wording rules —
   `triage` (failure mode)); plus the check whether the spec exists. Not just the
   traceback.

## Findings

The clusters are the findings content — one entry per cluster (C1…): the root type,
the goal impact, the affected tests. The evidence grade and the ACH matrix below
carry the proof, per cluster.

   **Evidence and the grade.** A source is an independent method/attempt/channel of
   observation (a re-run, a manual re-pass, a product log, another test with the same
   defect) — not an artifact: junit + trace + screenshot of one run = **1** source,
   not three. The grade: ≥3 independent consistent sources → "confirmed"; 2 →
   "unconfirmed"; 1 → "suspicion". A contradicting source caps the grade at
   "unconfirmed", and the contradiction is a separate line, never averaged away.
   The report carries at least three evidence items briefly (E1..En — the source
   type, what it shows, the link/quote); the full list — in an appendix on request.

   **ACH when the root type is contested.** Build the evidence × type matrix
   (C — consistent / I — contradicts / NA) only when ≥2 plausible types remain or the
   decision drives a P0/P1 — otherwise classify directly, one line. Choose the type
   by the **minimum I** (least contradicted), not the maximum C — do not crown the
   version with the most confirmations. One line on what evidence would flip the
   conclusion (the marker for a re-analysis).

## Verdict

No scale — the terminal fact, in plain words: the **run suitability statement**
(suitability = reds / (reds + pass), the skip classes named) and the **P0 count**
(how many blocking decisions the run leaves open). A clean run states that too —
an empty claim is still a claim. A passing test is not a `verified` linkage
(`sh-contracts`) — the verdict does not upgrade passes into coverage.

## Risks — the impact zone

4. Risks (false acceptance, flakiness, tests tuned to the implementation, duplicated
   layers). Not only a line in the report — when a risk outlives the report
   (systematic, not one-off), record it in the project's risk register if the user
   keeps one; the run report is the default home. Flakiness is measured across runs,
   never judged from one (code changed between runs → that is "instability", not
   proven flakiness).

   **The quarantine threshold (a test).** A test with a fail share ≥5% across ≥10
   runs **without changes** to its code/locator/seed — a quarantine candidate: mark it
   (a skip with the reason "quarantine C<N>", or an xfail when coverage still needs
   it), create/update its cluster card with a review date (default +14 days) and the
   threshold as the trigger. Lift a quarantine only after a live re-pass confirming
   stability — never automatically by the expiry of the term.

   **The quarantine threshold (a suite).** Tests marked "quarantine" >5% of the
   suite — a warning (a systematic "quarantine is growing" risk); >10% — an urgent
   stabilization signal: escalate explicitly in the chat, do not accumulate silently.

## Next actions

5. Decision options with a P0–P3 priority, the effect on the run, and the owner
   (QA / analyst / dev). Do not fix the product and do not rewrite spec-based tests
   "to make it green". The deferral candidates land as rows in the run's deferral
   table (one copy of the status — `references/triage-placement.md`); the decision
   belongs to the user, not to this report.

## Set aside (optional)

The declined items, one line each with the reason: checks skipped by the user's
qualifier, clusters left unplaced (the question registry paused by the user),
risks deliberately not registered.
