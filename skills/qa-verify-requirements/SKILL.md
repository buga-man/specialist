---
name: qa-verify-requirements
description: Static verification of a requirements package — business requirements, specs, or an external customer document — before test design. Finds ambiguity, incompleteness, inconsistency, and untestable ACs, and files them as findings and questions for the requirement owner. Use when requirements arrive and tests must be designed against them; reviewing an existing test case is qa-review-tc, criterion verdicts on an implementation are spec-review, live-stand acceptance is stand-acceptance. Attacking a draft spec for holes before planning is test-analysis — this skill verifies an incoming requirements package against its own wording.
---

# Requirements verification

Static testing of requirements (the ISTQB sense) — before any dynamic testing.
QA **verifies** the requirements; it does not do the owner's elicitation. Findings go
to the requirement owner as a report.

The three questions behind every check: (1) is there an observable expected result?
(2) does the text allow exactly one interpretation? (3) do any two statements
contradict each other?

## 1. Input

1. The path/ID — a business requirement, a spec, a folder, or an external customer
   document (either ID scheme of `sh-traceability`).
2. The mode — report only / propose text edits (unapplied) / apply the patch after
   the owner's explicit approval.
3. The project's requirement sources and layout — ask the user on first run; record
   the answers in the session report.

## 2. The algorithm

1. Identify the ID scheme (A — multi-level, B — REQ→SPEC, or mixed) — `sh-traceability`.
2. Walk the reader checklist below — as **defect criteria**, never as "how to author
   a requirement".
3. For every AC — can a positive **and** a negative/edge case be built from it? If
   not — an untestable/ambiguous defect.
4. Cross-check contradictions between ACs, across requirements, and against
   neighboring specs and recorded decisions.
5. Traceability — do the IDs exist; where will a test case's `parent` attach; what
   is missing for the RTM (`sh-traceability`).
6. Never invent the missing requirements — findings and questions only.
7. A finding becomes a question through the `qa-failure-triage` gate — with the top
   source file + section + the concrete source scenarios; without that citation it
   does not enter the registry.

## 3. The defect types

| Type | Example | What to ask for |
|---|---|---|
| Ambiguity | "fast" | a metric |
| Incompleteness | no payment-failure case | the missing AC/scenario |
| Inconsistency | conflicting ACs | a priority ruling |
| Untestable | "a convenient UI" | a measurable criterion |
| Missing trace | no ID / no parent | the ID per the project's scheme |

A measurable criterion carries four fields — criterion, measurement method,
threshold, environment (`spec-review`); this table only names what to ask for.

## 4. The reader checklist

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
- For an API spec — contract completeness (endpoints, examples, status codes) as
  the basis of the API tests.

**Decomposition (when reviewing a spec's size)**

- A spec with no standalone value, or visibly more than 1–2 days of work → a
  question to the owner; do not split the file unprompted.

## 5. The sufficiency pass (the reviewer's extra)

- Are the spec's scenarios enough to prove each AC?
- For an API spec — is the contract complete enough to design the API tests?
- Produce the two-list verdict: **what QA can cover now** vs **what is blocked by a
  requirement defect**.

The report follows the report core like `qa-review-tc` — but the object is the
requirements package, not a test case. Never edit the
requirements without an explicit request; at most — a proposed diff in the chat.

## 6. The exit

The report carries the report core — the report contract v2
(`code-review`, `references/report-contract.md`) — the same skeleton as
`qa-review-tc`, the object is the requirements package.

Report core: Summary / Findings / Verdict / Next actions.

- **Summary** — the requirement set (path/IDs, the ID scheme, the mode) + the BLUF:
  how many defects, which defect types dominate, the coverage outlook in one line.
- **Findings** — the defect table (the defect types stay §3's vocabulary:
  Ambiguity / Incompleteness / Inconsistency / Untestable / Missing trace):

  | ID | Defect type | Citation (file + section + source scenario) | Question / recommendation | Blocks test design? |
  |---|---|---|---|---|

  The **Citation** column is mandatory — the top source file + section + the concrete
  source scenarios (+ the AC number where relevant) + the fragment
  (`qa-failure-triage`). A missing spec file is stated **in addition**; an empty
  citation or a chapter number without a scenario is a defect of the report itself.
- **Verdict** — ready for test design / needs the requirement owner's rework —
  backed by the two lists of §5 (what QA can cover now vs what is blocked by a
  requirement defect).
- **Next actions** — the blocked list routed to who answers what: every
  blocks-test-design defect becomes a question in the open-questions registry
  (`qa-requirement-questions`) with its owner; the coverable-now list proceeds to
  test design. Nothing blocked — `Next actions: none`.

## 7. Never rewrite a requirement source — append only

Top-level requirement sources are often exports from a wiki or an external system;
their numbering anchors a web of linked artifacts (specs, test cases, `source_us`,
registries) — any shift breaks them. **Never** rewrite or renumber such a document,
even with a full owner answer in hand. The only allowed edit — **append the missing
piece verbatim** from its source (or the verbatim quote of the owner's answer — not
a paraphrase), in place, without shifting the existing numbering. No verbatim source
at hand (only an oral retelling) — ask for the exact citation; an agent's temporary
wording without a citation is itself an ambiguity finding, not an edit.
