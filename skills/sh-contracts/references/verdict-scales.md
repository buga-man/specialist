# Verdict scales and terms

The scales deliberately stay separate — each grades a different axis, and the same word
("confirmed") means different things in different scales. Do not translate between them
silently: name the scale when you carry a verdict across skills.

| Scale | Owning surface | The axis it grades |
|---|---|---|
| confidence — confirmed / likely / unverified / refuted | defect triage | is a reported defect reproducible at the claimed revision |
| proof grade — confirmed / unconfirmed / suspicion | run analysis | how strong the evidence behind a requirements question is |
| blocker / worth fixing / note | code quality review | code-review severity |
| 🔴 blockers / 🟡 warnings / 🔵 suggestions | test-case document review | the test-case document review |
| PASS / FAIL + evidence | live-stand acceptance | each acceptance check |
| Breaking / Non-breaking | API contract curation | contract change classes |
| Critical / High / Medium / Low | review, healing and run analysis | reported-finding priority |

The report contract v2 unifies the section skeleton, not this vocabulary: every
report-class artifact carries the same core (`Summary / Findings / Verdict / Next
actions`), and its `## Verdict` section names which scale it speaks in.

Terms: **canon** — the requirement's behavior as the source of truth; **prototype** — a
temporary implementation, never canon; **cluster card** — one cluster = one root = one
decision; **run report** — the dated run analysis under `docs/qa/runs/`; **cases
artifact** — the TEST-ID'd `docs/chains/<slug>/tests/cases-<repo>.md` (legacy
`docs/tests/*-cases.md`); **TC/AC** — test case / acceptance criterion; **quarantine** —
a test parked out of the run by the thresholds, not a pass; **TEST-ID** — the stable id
joining case, test, and registry; **instance profile** — the ask-once project specifics,
recorded in the session report.

A verdict without evidence is an opinion. Every finding carries file, line, a trigger
scenario and severity; acceptance also carries the command or observation that produced
it. Criterion by criterion: passed / failed / unverifiable-with-reason. Never average,
never say "mostly passes", and never substitute effort points for a verdict.
