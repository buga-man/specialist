---
name: test-analysis
description: Static verification of a specification before code exists — attack a draft spec chain for holes (undefined behavior, missing error paths, contradictions, missed criteria, corner cases) or verify an incoming requirements package for ambiguity, incompleteness, inconsistency, untestable criteria, missing traceability. Produces a report with proposed amendments and owner questions, never edits a spec silently. Use before planning or test design; code bugs are bug-hunt and code quality is code-review.
---

# Test analysis (static verification of the specification)

The spec is a product, and this skill hunts its defects before code exists. Two modes
share one discipline — findings and questions, never invented requirements or silent
edits:

- **Mode A — draft spec chain** (business, system, repo specs) → a gaps report:
  holes, contradictions, missed criteria, corner cases, vague wording, proposed amendments.
- **Mode B — incoming requirements package** (external document, ticket export) → a
  verification report and owner questions: ambiguity, incompleteness, inconsistency,
  untestable criteria, missing traceability.

The three questions in both modes: (1) is there an observable expected result? (2)
does the text allow exactly one interpretation? (3) do any two statements contradict?

## Mode A — the spec-side adversarial pass

Runs twice in a feature's life, once per spec tier: on the **business spec** after
brainstorm and before `system-thinking` (criteria, business cases, glossary), and on
the **system and repo specs** before `implementation-plan` (contract error tables,
elements tables, repo-side seams). The passes share the probe and the axes; the second
works the mining surfaces the first did not have. A trivial fix skips this skill (the
fast lane); a cross-repo contract change never does.

Flow: 1 read the chain → 2 probe (script) → 3 holes → 4 mine missed criteria → 5 corner-case axes → 6 formalize → 7 gaps report.

### 1. Read the chain

- The target is the tier this run is for (see above): the business spec — criteria,
  business cases, open questions — on the first run; the system and repo specs —
  contract error tables, field lists, UI elements tables — on the second.
- The rest of the chain is context and the formal pass's check surface: contradictions
  between documents, an error row no criterion covers, a term used but never defined in
  the glossary.
- A cases artifact for this topic (`docs/chains/<slug>/tests/cases-<repo>.md` or legacy `docs/tests/*-cases.md`), when one exists, joins the
  surface — the gaps report and the cases artifact must not disagree about coverage.

### 2. The mechanical probe — the script

```bash
node "<skill-dir>/scripts/probe.mjs" docs/chains/<slug>/spec.md
```

`<skill-dir>` is the directory of this SKILL.md — the host reports it when the skill
loads; resolve the path from there.

The script catches what needs no judgment: a must criterion without a `Verify:`,
duplicated criterion texts, unmeasurable wording (the bilingual vague list), the
must-count band, and three hole signals — no error-path criterion, no boundary
criterion, dual-mode keywords with no both-modes criterion. Fix what it names; exit 1
means errors — the spec is not ready to hand downstream.

### 3. Holes — what the spec does not say

- **Undefined behavior** — for each action and each data element, the cases the spec
  never answers: what happens on empty, on invalid, on the second attempt, when the
  actor lacks permission. Each unnamed case is a hole, named as a question.
- **Missing error paths** — every failure the flow can meet and the spec does not
  route: partial failure midway, timeout, retry, rollback visibility.
- **Contradictions** — between criteria, between spec and system spec (a field the
  repo spec requires the system spec never carries), between criteria and recorded
  decisions.
- **Undefined terms** — a word a criterion depends on that the glossary does not
  define; an undefined term makes its criterion unverifiable, however well shaped.

### 4. Mine the missed criteria

Systematic sources — each row of these is a criterion waiting to be written:

- **Contract error tables** (system spec §3): every error row a consumer can receive
  is an observable behavior — a criterion per row.
- **UI elements tables** (repo spec): element × visible-when × behavior — each cell a
  checkable claim.
- **Data invariants** — uniqueness, referential integrity, ordering, limits the prose
  assumes but never states.
- **NFRs hiding in prose** — "fast", "reliable", "supports many users" become criteria
  only with the four fields — criterion + measurement method + threshold + environment.
  Missing any field is the hole; the proposed criterion supplies all four.
- **Business cases' failure continuations** — each case step that can fail has an
  outcome nobody specified.
- **History** — the area's prior `*-audit` / `*-triage` / `*-gaps` reports: every
  defect class that fired there proposes a criterion against its recurrence.

The diff is the deliverable: enumerate the mined criteria, strike the ones the spec
already has (naming where), and the remainder is the missed-criteria list.

### 5. Corner-case axes — enumerate, do not recall

Walk every data element and interaction by axes, in order — a case found by walking
the axis list, not by remembering:

- **Boundaries** — empty / null, one, many, max, negative, zero, unicode, timezone
  and DST edges, clock skew.
- **State transitions** — states enterable but never left and never re-entered; the
  incomplete transition table; the transition nobody forbids.
- **Dual modes** — every mode/flag/environment pair (sandbox vs production, flag on
  vs off, dev vs prod login): each pair needs both columns checked. The same model
  writing and reviewing shares one blind spot here — this axis catches it.
- **Permissions** — actor × action grid; the empty cells are holes.
- **Concurrency** — simultaneous edits, double submit, check-then-act on shared state.

This axis list is the canonical one — `test-design` §3 executes the same five as case
rows; a change here lands there in the same edit, or the two skills drift.

#### Scouts — parallel axes and sources (stages 4–5, a wide spec)

The mining sources (§4) and the axes (§5) are independent readers — a wide spec may
fan them out read-only through `scouts` (grant first; no grant — sequential; fresh
context per scout): one scout per source or axis returns raw candidates — holes as
questions, mined criteria with their evidence line. The mined-criteria diff and dedupe
(strike what the spec already has), axis coverage note, formalization (§6), and report
stay central. The probe script never fans out.

### 6. Formalize the vague

A vague criterion does not get deleted — it gets a table:

- **Decision table** — conditions × actions; every rule row becomes an EARS criterion
  with its own `Verify:`. Ambiguity survives as an incomplete table (a condition
  combination with no action row) — visible, countable, fixable.
- **State table** — for stateful behavior — the transition table IS the spec; prose
  bows to it.

### 7. The gaps report

- Save as `docs/chains/YYYY-MM-DD-<topic>/reports/gaps.md` — a report inside the
  chain dossier, not a spec-chain link (a report never closes a chain).
- The report follows the report contract v2 (`sh-contracts`'s `references/report-contract.md`) — the
  core sections in order, domain sections in the two zones only:
  - **Summary** — the BLUF (what was probed, how it came out) plus the axis coverage
    line: which axes were walked, which had nothing to find — silence per axis is
    recorded, not assumed.
  - **Findings** — the classed findings, location first. Every finding is one of:
    **hole** (the unnamed case, as a question), **missed criterion** (ready to
    paste — EARS shape, must/should, and a `Verify:` with a grader type),
    **contradiction** (both sides quoted), **vague** (the proposed decision table
    attached).
  - **Verdict** — no scale: the report proposes, it does not pass sentence. The
    terminal fact is the counts-by-class statement (holes / missed criteria /
    contradictions / vague).
  - **Next actions** — the proposed amendments and where they travel: to the owning
    spec as **amendments the user approves** — this skill never edits a spec
    silently.
  - **Set aside** — candidates probed and dropped, one line each with the reason
    (only when something was declined).
- **Grader types** — every proposed `Verify:` names who decides:
  `Verify: command — <cmd> → <expected>` (deterministic; the default to aim for),
  `Verify: stand — <what is observed on the live stand>`,
  `Verify: manual — <who observes what>`,
  `Verify: model — <the judgment call>` (a last resort, marked honestly — a model
  grader never proves; it opines).

## Mode B — incoming requirements package

1. **Input** — the path or ID of a business requirement, a spec, a folder, or an
   external customer document (either ID scheme of `sh-traceability`); the mode —
   report only / propose text edits (unapplied) / apply the patch after the owner's
   explicit approval; the project's requirement sources and layout — ask the user on
   first run and record the answers in the session report.
2. **Algorithm** — identify the ID scheme (A — multi-level, B — REQ→SPEC, or mixed);
   walk the defect criteria and reader checklist in
   `references/requirements-verification.md`; for every AC test whether a positive
   and a negative/edge case can be built from it; cross-check contradictions between
   ACs, across requirements, and against neighboring specs and recorded decisions;
   check traceability — do the IDs exist, where does a test case's `parent` attach,
   what is missing for the RTM.
3. **Never invent the missing requirements** — findings and questions only. A finding
   becomes a question through the `qa-failure-triage` gate — with the top source
   file + section + the concrete source scenarios; without that citation it does not
   enter the registry.
4. **Report** — follows the report core below with the requirements package as its
   object: Summary (the set, IDs, scheme, mode, BLUF) → Findings (the defect table with
   mandatory citations) → Verdict (ready for test design or needs rework, backed by the
   coverable-now vs blocked lists) → Next actions (blocked findings → questions via
   `qa-failure-triage`; the rest → `test-design`). Full shape —
   `references/requirements-verification.md`.
5. **Never rewrite a requirement source — append only.** Never rewrite or renumber an
   external source, even with a full owner answer; append only the missing piece
   verbatim from its source (or the owner's verbatim quote), without shifting numbering.
   No source at hand — ask for the citation (`references/requirements-verification.md`).

## Report contract

Both modes follow the report contract v2 (`sh-contracts`'s `references/report-contract.md`):

Report core: Summary / Findings / Verdict / Next actions.

Mode A saves `docs/chains/YYYY-MM-DD-<topic>/reports/gaps.md` (classed findings, axis coverage,
grader-typed amendments); Mode B reports against the requirements package (defect
table with citations, two-list verdict, next actions to questions or `test-design`).

## Rules

- **A hole is a question, not an invention** — the skill never answers for the spec;
  it names what the spec left unanswered and proposes the shape of the answer.
- **Every proposed criterion is verifiable** — EARS shape, must/should mark, grader
  type; a proposal without a `Verify:` repeats the disease it treats.
- **The probe script runs before judgment in Mode A** — its findings are quoted in
  the report; a report that skips a script error explains why.
- **Proportionality** — the pass scales with the blast radius (`system-thinking`'s
  classes); a small feature gets the probe and the axes, a cross-repo change gets
  every pass.
- **Mode B is read-only on the source** — never edit requirements without an explicit
  request; at most a proposed diff in the chat; append-only applies to any allowed
  edit.

## Next

Mode A missed criteria and holes → amendments through the spec-owning role (business —
analyst; system/repo — architect; the user approves). Mode B blocked findings →
`qa-failure-triage` questions with the owner; the coverable-now list proceeds.
The accepted criteria → `test-design` — the cases artifact turns them into a
TEST-ID'd executable suite; `implementation-plan` may start in parallel on the
unaffected tasks.