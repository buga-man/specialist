# The final report

The report the executor writes after the last task — a human or the next session
reads only this list. It runs the report core (the report contract v2): the
implemented state (tasks, commits) is the **Summary** slot; **Findings** holds the
decisions, ambiguous readings, deviations, and amendments; **Verdict** has no scale —
the merge evidence is the terminal fact; **Next actions** holds the unproven tests and
the self-review notes as the reviewer's starting points:

- **Touched surface** — what the change reaches beyond its obvious paths, and where
  regression risk now sits: shared modules and helpers touched, contracts their
  consumers depend on, fixtures/config/data the change moved. The reviewer's starting
  map — so a fresh session starts at the deep end, not by re-discovering the blast
  radius. Empty is a claim too: "the change reaches nothing beyond its diff".
- **Merge evidence** — show, don't claim: the exact test that failed before the change
  and passes after (execution evidence outranks a screenshot; a screenshot outranks
  prose), and one line of merge safety — the change is a one-way door (hard to roll
  back) or a two-way one (cheap), with the blast radius named (the touched surface
  above is that map).
- **Decisions the specs did not cover** — behavior you added, and why.
- **Ambiguous readings** — where a spec admits several readings: which one you implemented,
  and what the alternative was. This is the one place a human is genuinely needed: the
  oracle is the author's intent, not your reading of it.
- **Deviations from the plan** — the rulings.
- **Spec amendments** — changes made to the specs mid-implementation, each with its
  approval trail.
- **Unproven tests and deferred items** — tests that could not be proven falsifiable, and why.
- **Self-review notes** — the spots the self-review pass could not resolve; the
  reviewer's starting points, so a fresh session is not spent rediscovering them.
