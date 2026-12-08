---
id: docs-sanity-followup-quick
children: []
status: approved
last-updated: 2026-12-08
---

# Review fixes + the time-weight-edge wave (quick plan)

- Date: 2026-12-08
- Status: approved — the user's «давай выполним идею выше» after the spec-review
  verdict (accepted with notes, `docs/specs/2026-12-08-docs-sanity-specialist-review.md`);
  the review's three questions follow the executor's recommendations the reply did not
  contest: ruling 7 accepted as recorded (the first live sweep re-verifies the fixed
  guidance), AM-1–AM-3 accepted, F-1/F-2 fixed now.
- Specs: the review report (findings F-1…F-6, amendments AM-1…AM-3, ruling 7) and the
  user's idea of 2026-12-08 — decisions in newer files override older ones and an agent
  cannot tell. The answer: the change date shown where documents are compared; a sweep
  class that turns silent overrides into explicit `supersedes` edges; the doctrine
  paragraph. Significance stays a verdict (`load-bearing`, shipped in 0.51.0's branch);
  search is never ranked by recency — freshness is not relevance, a fresh noise document
  must not outrank a hub.
- Green: `npm test` is green only from Task 5 on (the mirrors lag their sources); every
  task's own tests are green at its commit.

## Criteria

1. The analyst cycle card carries the sanity row exactly once (source and mirror); the
   docs-sanity plan's Task 6 carries `- Done: bebe6a0`.
2. The fixture key names the freshness split; the acceptance test holds the audit's
   `freshness.committed`/`edited` against it (AM-2) — `EDITED-001` and `UNTRACKED-001`
   in `edited`, every other document in `committed`.
3. Search hits (text suffix and `--json` field `changed`) and map rows (the text
   column `Changed` and the `--json` field `changed`) carry the change date when git
   answers; absent everywhere when it does not (the D8 silence). The date is the
   audit's change date — the git author date, or the edit day.
4. The sweep carries a **superseded-without-an-edge** finding class: a pair about one
   element whose facts disagree and whose change dates differ → the routing table
   proposes a `supersedes` edge from the newer document to the older (the owner's act).
   The recipe grades the status-chain class (AM-1) and G7 counts corpus documents
   (AM-3) — recorded as accepted amendments in the design note.
5. The mirrors follow; `npm test` green; `health` pass.

## Tasks

### Task 1: the review's two worth-fixing findings
- Done: c72ebd9
- Files: `skills/role-analyst/SKILL.md`, `docs/plans/2026-12-08-docs-sanity-specialist.md`,
  `docs/plans/2026-12-08-docs-sanity-followup-quick.md`
- Do: delete the duplicated sanity row (`skills/role-analyst/SKILL.md:21`); add
  `- Done: bebe6a0` to the plan's Task 6.
- Verify: `git grep -c "^| sanity" skills/role-analyst/SKILL.md` → `1`.
- Commit: `fix(docs-sanity): the review's findings — one sanity row, the lost marker`

### Task 2: the freshness split pinned by the fixture key (AM-2)
- Done: c8ffc73 (amended — the restore of the split heuristic rides in the same commit)
- Files: `skills/kb-index/scripts/lib/kb-fixture.mjs`, `skills/kb-index/scripts/lib/kb-fixture.test.mjs`
- Do: the key gains `freshnessSplit: { edited, committed }`; the acceptance test asserts
  the audit's `freshness.committed`/`edited` hold it (at build time every mtime is the
  build day and both commits are backdated, so the committed paths cannot collide with
  the mtime-day heuristic).
- Verify: `node --test skills/kb-index/scripts/lib/kb-fixture.test.mjs` → exit 0; the
  discriminator stands in the assertion itself.
- Commit: `test(kb-index): the freshness split is pinned by the fixture key`

### Task 3: the change date rides the comparison surfaces
- Done: 2dd0846
- Files: `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`,
  `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`
- Do: `search` hits — a ` (changed YYYY-MM-DD)` suffix in the text, a `changed` field in
  `--json`; `map` rows — a `Changed` column in the text map and a `changed` field in
  `map --json`; one `gitChangeDates` call per command over the shown paths, and one per
  build over the record paths for the stored maps; absent when git cannot answer.
- Verify: new tests — a dated corpus shows dates on both surfaces, a plain corpus stays
  silent; the existing suite green.
- Commit: `feat(kb-index): the change date rides the search hits and the map rows`

### Task 4: the sweep class and the records
- Done: d1a3bdc
- Files: `skills/docs-sanity/SKILL.md`, `skills/docs-sanity/references/sweep.md`,
  `docs/docs-sanity-design.md`
- Do: the superseded-without-an-edge class in the Stage 2 procedure (the `edge` route of
  the routing table); one line in SKILL.md's comparison stage; the design note — the
  time-verdict-edge paragraph, AM-1 (the recipe grades every planted status chain) and
  AM-3 (G7 counts corpus documents) recorded as accepted; the digest refreshed.
- Verify: `node skills/kb-index/scripts/kb.mjs health` → `verdict: pass`;
  `git grep -c "superseded-without-an-edge" skills/docs-sanity/references/sweep.md` → ≥ 1.
- Commit: `docs(docs-sanity): superseded-without-an-edge — the sweep class and the records`

### Task 5: mirrors and the suite
- Done: 7021913
- Files: `docs/skill-index.md`, `roles/**`
- Do: from a clean tree, `node scripts/compliance.mjs --fix`; check the diff; commit.
- Verify: `node scripts/compliance.mjs` → exit 0; `npm test` → exit 0;
  `node skills/kb-index/scripts/kb.mjs health` → `verdict: pass`.
- Commit: `chore(compliance): the derived trees follow the map and the boundary edits`

## Revert

Each task reverts by its commit; Task 5's mirror regeneration repeats after any wording
fix. The shape constants are untouched by this wave — no index migration.
