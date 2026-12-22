# The report sections — spec-review

The section-by-section detail of the review report. The **shape** of the report —
the fixed order of the sections, the summary and findings rules, the verdict scale,
the 50-row cap — belongs to the report contract
(`sh-contracts`'s `references/report-contract.md`); this file carries what is specific to a spec
review: what each section holds, the amendment lifecycle, and the re-review deltas.

## Summary — the BLUF

What was reviewed and the outcome in the overall verdict's words, then the cycle
line `Cycle: plan YYYY-MM-DD → accepted YYYY-MM-DD (N days)` — the dates ride
the file-name slugs, so no state is stored; aggregated across features it is
tech-writer's cycle-times table.

## Findings — the criterion table

The per-criterion table (item, verdict, evidence), then the deviations, each with
its gap class (the skill's §2). On a re-review after fixes — failed rows
re-verified, fresh ground walked — the section opens with the `Re-verified:` line
and the verdict deltas: previously-passed criteria that now fail are regressions
named first (`12/16 → 15/16 items passing`), previously-unverifiable ones that
gained evidence are progress.

## Verdict — the overall call

**accepted** / **accepted with notes** / **changes required**. The loop's terminal
marker lands here: a pass with zero failed criteria and zero actionable deviations
is terminal — `Converged: pass N`; write nothing new to look busy (a re-review
that invents filler findings has stopped reviewing). Until then every report names
what is still open.

## Impact zone — the proposed spec amendments

Each amendment carries an explicit status — `proposed` when written; the user's
decision updates it to `accepted YYYY-MM-DD` or `rejected YYYY-MM-DD (<reason in
one line>)`. The reviewer records the decision, never makes it. An amendment left
`proposed` stays open across reports: the next review re-verifies the gap and
carries the amendment forward with its age — a proposal nobody decided on is a debt
the pipeline owes. An accepted clarification appends to the spec's session-dated
journal (`- Q: <question> → A: <answer>`) and the touched section is edited
atomically — no obsolete text survives next to the answer. An amendment that changes
an existing contract or public interface carries its blast-radius class — breaking /
additive, the owning spec's contract rules — so the user decides on the blast
radius, not just the wording.

## Next actions — the handback

The changes-required items back into the plan as tasks; a plain bug (not a spec
deviation) to root-cause (a known failing case — the dev role, if installed) or
review-code (hunt mode) (a wider adversarial sweep); the questions for the user (the skill's §4)
and what remains unverifiable — "check on a live environment" is a legitimate
verdict, hand it over as a task, not a hope. Empty is written `Next actions: none`,
never omitted.

## Set aside — what was dropped

Findings considered and dropped, one line each with the reason.
