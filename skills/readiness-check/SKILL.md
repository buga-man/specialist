---
name: readiness-check
description: Run the readiness gate on a brief, initiative, or business spec before stakeholders see it — check that TBDs carry a validation path, metrics have owners and data sources, alternatives and cost of inaction exist, and open questions carry working assumptions — and prepare and check a business sign-off (UAT) checklist tied to the spec's acceptance criteria, leaving every verdict to the sign-off owner. Use when asked whether an artifact is ready to defend or hand off, or for user acceptance and a sign-off checklist. Readiness reports gaps and changes nothing; sign-off never invents a verdict or evidence.
---

# readiness-check — is the artifact ready to take to the business?

Before a brief, initiative, or business spec goes to stakeholders, the PM or BA
wants an honest answer to one question: what will someone ask that this
artifact cannot answer yet? Many of those gaps need no judgment: a metric
without an owner, an alternative that was never considered, an open question
with no working assumption, a `TBD` with no validation path. This skill checks
them mechanically and names what to fix in the source artifact.

## Input

- One artifact file: `docs/product/brief.md`, an initiative
  (`docs/product/YYYY-MM-DD-<initiative>.md`), or a business spec
  (`docs/chains/YYYY-MM-DD-<topic>/spec.md`).
- Optional `--kind brief|initiative|spec` when auto-detection is ambiguous.

The skill **reports findings and changes nothing** — the artifact stays the
source of truth; fix it with the skill that owns it.

## Flow

1. **Run the check** over the artifact:

```bash
node "<skill-dir>/scripts/readiness-check.mjs" "<artifact.md>"
```

The script detects the kind from the path and content unless `--kind` is given.
It exits 0 when the artifact is ready and 1 with a finding list when it is not.

2. **Read the findings by kind** — `references/checklist.md` explains what each
   check protects and the judgment checks that remain human:
   - **Common:** every `TBD` carries `needs validation via <how>`; the Open
     questions section exists and every question row has a working assumption.
   - **Brief:** problem, audience, goals and metrics (owner and data source on
     every metric row), stakeholders, constraints, sources, open questions,
     handoff to `product-discovery` are present and non-empty.
   - **Initiative:** the one-pager carries problem, value hypothesis, cost of
     inaction, alternatives (at least two, including do nothing), an estimate
     marked as an estimate with its source, and what is asked from the
     business; the sections carry actors, risk, why now, consciously not doing,
     and open questions; an initiative must not contain acceptance criteria.
   - **Spec:** the business summary carries value hypothesis, cost of inaction,
     and alternatives (including do nothing); scope names in-scope and
     out-of-scope; acceptance criteria are numbered; success metrics name an
     owner and a data source on every row; open questions are present.
3. **Route each finding to its owner:**
   - a missing value or field → tell the user which question to answer; update
     the artifact with the owning skill (`project-brief`,
     `product-discovery`, or `brainstorm`).
   - an assumption that needs a home → add a row to the assumptions register
     with `decision-log`.
   - a blocking open question → do not proceed; bring it to the user, not to
     the stakeholder meeting.
4. **Re-run** after fixes; a clean check is the handoff precondition. Report
   the remaining judgment gaps (what the script cannot judge) explicitly.

## What the script does not judge

The mechanical gate does not replace the judgment checks in
`references/checklist.md`: whether the problem is real, whether the numbers are
sourced, whether the alternatives are genuine, whether the estimate is credible.
It confirms the **form** those answers must have; the author and the user
confirm the content.

## Business sign-off mode

When the ask is user acceptance for delivered criteria, prepare and mechanically check
the business sign-off checklist: tie every acceptance criterion of the spec's section 4
to a business scenario (role, preconditions, steps, expected result, criterion
reference), write `<product-root>/docs/product/signoff/YYYY-MM-DD-<feature>-signoff.md`
(format in `references/signoff-format.md`), and validate it with
`scripts/signoff-check.mjs`. Every verdict starts `not run`; only the sign-off owner or
a witness records `pass` / `fail` / `blocked` with evidence. The agent never accepts
work or invents evidence; a failed scenario routes to `defect-triage` or the
`launch-plan` risks. The full protocol lives in `references/business-signoff.md`.

## Hard boundaries

- **Read-only gate.** It never edits the artifact and never invents a missing
  value; fix the source with the owning skill and re-run.
- **No approved-spec auditing.** Acceptance-criteria structure and shape checks
  belong to `brainstorm`'s own gates; this gate checks readiness for defense.
- **No product decisions.** Whether to defend, drop, or rework an artifact is
  the user's call.
