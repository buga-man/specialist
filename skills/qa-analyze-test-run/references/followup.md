## 4. Traceability

Run the `sh-contracts` traceability mode over the affected chains (requirement → spec → test case → test)
from this run. Note in the report: what is stale, what is proposed, where a test-case
ID diverges from its file.

## 5. Coverage

If the project keeps a coverage document (ask the user), update it there; otherwise
the coverage claims stay in this report. The UI pass rate **does not** raise
spec-based coverage. The number `passed/(passed+failed+error)` is the **pass rate** —
never write "execution NN%": that is the pass rate, not the launched share.

Confidence in a "this AC/feature works" claim is not a "guarantee" (a finite sample
of runs does not prove a universal claim — it only fails to refute it within the
checked bounds). Bands, not percentages — except the flaky share, which is a
legitimate empirical frequency:

| Condition | Wording |
|---|---|
| 100% of the AC covered, ≥2 consecutive green runs | "not refuted within the coverage" |
| partial coverage | "confidence is limited — AC X, Y have no test" (list them) |
| green, but no second run | "reproducibility not checked" |
| unstable | "flaky N% over the last M runs" |
| no test / no spec | "not checked" — never confuse with "works" |

## 6. A periodic report

A status/completion or go/no-go report across several runs is its own task — the
user asks for it when they want it; this skill's scope is the single run.

## The chat exit

Briefly — the pass rate, the top clusters (proof grade, the ACH type if one was
built), the P0s, where the new clusters landed, the open questions without answers,
the paths of the report and any updated artifacts. Separately — the deferral
candidates (they do not block the goal): candidates without a decision. No commit.
