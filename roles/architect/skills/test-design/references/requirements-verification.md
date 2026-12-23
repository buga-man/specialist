# Requirements verification reference (Mode B)

Detailed defect criteria, reader checklist, and sufficiency pass for Mode B of
The analysis mode of `test-design` — static verification of an incoming requirements package before
test design. QA verifies the requirements; it does not do the owner's elicitation.
Findings go to the requirement owner as a report; never invent missing requirements.

## Defect types

| Type | Example | What to ask for |
|---|---|---|
| Ambiguity | "fast" | a metric |
| Incompleteness | no payment-failure case | the missing AC/scenario |
| Inconsistency | conflicting ACs | a priority ruling |
| Untestable | "a convenient UI" | a measurable criterion |
| Missing trace | no ID / no parent | the ID per the project's scheme |

A measurable criterion carries four fields — criterion, measurement method, threshold,
environment (`spec-review`); this table only names what to ask for.

## Reader checklist

**Value**

- The requirement states the need, not the solution.
- The ACs are sufficient and not redundant relative to the value.
- The spec's scenarios prove every target AC; errors are described concretely.

**Content / testability**

- ACs are binary; no open questions left before anything is built on them.
- The happy path and the boundaries/errors are in the spec — or the gap is itself a
  finding.
- No contradictions with neighboring requirements or decisions.

**Structure / traceability**

- YAML `id`/`parent`/`status` present and consistent (children ↔ parents, both ways).
- For an API spec — contract completeness (endpoints, examples, status codes) as the
  basis of the API tests.

**Decomposition (when reviewing a spec's size)**

- A spec with no standalone value, or visibly more than 1–2 days of work → a question
  to the owner; do not split the file unprompted.

## The sufficiency pass

- Are the spec's scenarios enough to prove each AC?
- For an API spec — is the contract complete enough to design the API tests?
- Produce the two-list verdict: **what QA can cover now** vs **what is blocked by a
  requirement defect**.

## The report

The report follows the report core (`sh-contracts`'s `references/report-contract.md`): Summary /
Findings / Verdict / Next actions. The object is the requirements package.

- **Summary** — the requirement set (path/IDs, ID scheme, mode) + the BLUF: how many
  defects, which defect types dominate, the coverage outlook in one line.
- **Findings** — the defect table; the defect types stay the vocabulary above:

  | ID | Defect type | Citation (file + section + source scenario) | Question / recommendation | Blocks test design? |
  |---|---|---|---|---|

  The **Citation** column is mandatory — top source file + section + concrete source
  scenarios (+ the AC number where relevant) + the fragment (`triage` failure mode). A
  missing spec file is stated in addition; an empty citation or a chapter number
  without a scenario is a defect of the report itself.
- **Verdict** — ready for test design / needs the requirement owner's rework — backed
  by the two lists of the sufficiency pass.
- **Next actions** — the blocked list routed to who answers what: every
  blocks-test-design defect becomes a question through `triage`'s failure mode with its
  owner; the coverable-now list proceeds to test design. Nothing blocked —
  `Next actions: none`.

## Source protection

Never rewrite or renumber an external requirement source, even with a full owner
answer in hand: numbering anchors a web of linked artifacts (specs, test cases,
`source_us`, registries). The only allowed edit is appending the missing piece
verbatim from its source (or the owner's verbatim quote, not a paraphrase), in place,
without shifting numbering. No verbatim source at hand — ask for the exact citation;
an agent's temporary wording without a citation is itself an ambiguity finding, not an
edit.