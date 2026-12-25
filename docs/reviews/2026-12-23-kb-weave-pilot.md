# kb-weave Task 0 — manual pilot on `docs/specs/**`

- Date: 2026-12-23
- Scope: `docs/specs/**` — 10 documents, 158,039 bytes
- Plan: `docs/plans/2026-12-23-kb-weave-specialist.md`, Task 0
- Nothing was written to any document: no frontmatter, no `## Related` block, no ledger.
  The report is the only file this task creates.

## Summary

The deterministic layer of the first plan was run by hand over the subtree (`build`,
`pass`, `coverage --json`, `suggest <doc> --limit 5 --json`), then the ten documents were
judged from their faces, frontmatter and section headings — 7,716 bytes read of 158,039
(4.9% of the subtree; the intros only, never a linear read).

Ten documents produced **11 accepted typed edges, all `related`**; 4 more suggestions
pointed at edges the documents already declared; 35 of the 50 top-5 suggestions were
rejected with a reason. The acceptance rate is the number this pilot exists to measure:
**22% of top-5 suggestions were real new edges (44% including already-declared ones)**.

## Findings

### Accepted edges (proposed — applied by the tooled wave, not by this task)

| Document | Target | Type | Reason |
|---|---|---|---|
| `docs/specs/2026-11-19-review-discipline-specialist-quality.md` | `docs/review-discipline.md` | related | quality review of `feat/review-discipline`; that note is the change's design |
| `docs/specs/2026-11-23-omp-specialist-quality.md` | `docs/hooks.md` | related | the omp change forks the kb-gate settle wiring `docs/hooks.md` documents |
| `docs/specs/2026-12-08-docs-sanity-specialist-arch.md` | `docs/plans/2026-12-08-docs-sanity-specialist.md` | related | pre-build arch review of that plan |
| `docs/specs/2026-12-08-docs-sanity-specialist-arch.md` | `docs/docs-sanity-design.md` | related | the design the plan is walked against |
| `docs/specs/2026-12-08-docs-sanity-specialist-review.md` | `docs/plans/2026-12-08-docs-sanity-specialist.md` | related | spec-review of that plan's implementation |
| `docs/specs/2026-12-08-docs-sanity-specialist-review.md` | `docs/docs-sanity-design.md` | related | the design the acceptance criteria are judged against |
| `docs/specs/2026-12-08-docs-sanity-specialist-review.md` | `docs/specs/2026-12-08-docs-sanity-specialist-arch.md` | related | the pre-build arch pass of the same chain |
| `docs/specs/2026-12-08-knowledge-control-specialist-quality.md` | `docs/plans/2026-12-07-knowledge-control-specialist.md` | related | the plan is the review's declared source of record (D1–D11) |
| `docs/specs/2026-12-08-merge-skill-pack-specialist-quality.md` | `docs/plans/2026-12-09-merge-skill-pack-rework.md` | related | the rework plan that answers this review |
| `docs/specs/2026-12-10-product-layer-specialist-arch.md` | `docs/plans/2026-12-10-product-layer-062.md` | related | the plan under review — already named in the unread `plan:` key |
| `docs/specs/2026-12-10-product-layer-specialist-arch.md` | `docs/product-layer-design.md` | related | the spec the plan is judged against — already named in the unread `spec:` key |

### Already-declared suggestions (no new edge)

| Document | Suggestion (score) | Already declared as |
|---|---|---|
| `docs/specs/2026-11-22-frontier.md` | `docs/not-adopted.md` (0.268) | markdown link |
| `docs/specs/2026-12-11-kb-search-adoption-implementation.md` | `docs/plans/2026-12-11-kb-search-adoption-specialist.md` (0.695) | `children` |
| `docs/specs/2026-12-11-kb-search-adoption-implementation.md` | `docs/specs/2026-12-11-kb-search-adoption.md` (0.511) | `parent` |
| `docs/specs/2026-12-11-kb-search-adoption.md` | `docs/specs/2026-12-11-kb-search-adoption-implementation.md` (0.511) | `children` |

### Rejected candidates (35) — reasons

Every rejection shares one reason family: **lexical overlap is not a relation**. The
concrete rejections, grouped:

- *The review method, not the object* — `skills/arch-review/SKILL.md` (0.240) for the
  product-layer arch review; `skills/kb-index/references/audit.md` (0.336) for the
  docs-sanity review; `skills/retro/SKILL.md` (0.285) for `frontier`.
- *The index pages and the changelog* — `README.md` (0.214), `extensions/README.md`
  (0.324), `docs/installation.md` (0.217), `docs/skills.md` (0.213, 0.258),
  `CHANGELOG.md` (0.220), `CODESTYLE.md` (0.267, 0.209). They mention the change; they
  are not the reviewed object.
- *The same vocabulary, another feature* — `docs/chains/2026-12-21-hardening-audit-findings/*`
  (0.218–0.229) sharing `mutation-guard-core`, `bash-policy-core`; the other
  `*-quality` report (0.235) sharing the word `worth-fixing`; the product-layer chain
  sharing `kb-core`, `fingerprint` (0.221); `docs/plans/2026-12-23-kb-link-graph-specialist.md`
  sharing `kb-core`, `orphans` (0.264–0.345); `docs/plans/2026-12-07-knowledge-control-specialist.md`
  sharing `digest` (0.263–0.311).
- *A follow-up scope, not the reviewed one* — `docs/plans/2026-12-08-docs-sanity-followup-quick.md`
  (0.398) is the follow-up plan, not the plan under review.
- *A duplicate of a sibling edge* — `docs/specs/2026-12-08-docs-sanity-specialist-review.md`
  (0.447) as a candidate for the arch review: the review points at the arch pass, one
  direction is enough.
- *Reached transitively* — `docs/plans/2026-12-11-kb-search-adoption-specialist.md`
  (0.427) from the business spec: the plan's `parent` is the implementation spec, whose
  `parent` is the business spec — the hierarchy already carries the chain.

### What the acceptance rate says about the similarity floor

- **Precision@1: 7 of 10 are new edges, 9 of 10 accepted-or-already-declared** (the one
  miss: the omp review's #1 `extensions/README.md` was rejected in favour of #2
  `docs/hooks.md`).
- **Precision@5: 11 of 50 new edges (22%), 15 of 50 including already-declared (30%).**
- **The score does not separate accepted from rejected**: accepted scores run 0.201–0.577,
  rejected ones 0.192–0.447 — the rejected sibling at 0.447 outscores four accepted
  edges. Raising `minScore` would drop true edges (`docs/product-layer-design.md` at
  0.201) before it drops the noise. **The floor is a recall knob for the candidate list,
  not a decision rule** — the agent's judgment is the filter, which is what D3 says.
- `df` cut-off works as intended: the shared boilerplate words (report scaffolding) never
  became a candidate in themselves.

### Taxonomy the subtree really carries

- `docType`: **1 of 10** documents carries a value, and it is a sentence, not a value —
  `arch-review — pre-build pass (the plan against the system spec)`. The other 9 have
  none.
- `status`: 3 `approved` (`frontier`, `kb-search-adoption`,
  `kb-search-adoption-implementation`), 6 empty, 1 a prose verdict
  (`findings — walk 3 (converged; walks 1-2 of 2026-12-10 are the predecessors)`).
- `id`: 3 of 10 carry one; 7 have no frontmatter at all.
- **Proposed vocabulary** (owner approves before any `doc-type` is written anywhere):
  `docTypes`: `spec`, `design`, `plan`, `adr`, `guide`, `arch-review`, `spec-review`,
  `quality-review`; `statuses`: `draft`, `proposed`, `approved`, `active`, `done`,
  `superseded` — and a review's *verdict* (`clean`, `findings`, `rework-required`) is a
  separate `verdict` field, never a status.
- **Split/move proposal (D7, not performed)**: six of the ten documents are review
  reports living in `docs/specs/` (`*-quality.md` ×3, the docs-sanity review and arch
  review, the product-layer arch review); their titles ("Review: …", "Arch review …")
  contradict the directory. Moving them to `docs/reviews/` would make the directory mean
  one thing. The owner decides; this task moves nothing.

### Cost

- Deterministic layer by hand: `build` + `pass` 0.48 s; 10 `suggest --limit 5 --json`
  calls 1.68 s (≈ 0.17 s each).
- Judgment read: **7,716 bytes of 158,039 (4.9%)** — frontmatter, intros and section
  headings only, ≈ 2.2k tokens at 3.5 chars/token; a linear read of the subtree would
  have been ≈ 45k tokens. Tokens: the host does not report a per-step count in this
  session — marked `n/a`, not estimated as a measurement.

## Verdict

**Pilot complete — 11 typed edges proposed (all `related`), 4 already-declared
suggestions confirmed, 35 rejected with reasons; 0 documents edited.** The deterministic
layer narrows the corpus to candidates in seconds; the judgment costs ~5% of a linear
read. The similarity floor is adequate as a candidate filter, not as an acceptance rule.

## Next actions

1. The owner reads this report — Tasks 1–8 of the weave plan are built only after it.
2. The owner approves (or edits) the proposed `docTypes` / `statuses` vocabulary before
   any `docType` is written.
3. The owner decides the `docs/specs/` → `docs/reviews/` move proposal.
4. Then the tooled wave (Task 9) applies the accepted edges — the diff is the review —
   and normalizes the frontmatter of the 7 documents that carry none.
