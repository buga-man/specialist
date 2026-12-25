# Review: feat/knowledge-control — quality of the digest layer (0.50.0)

Branch `feat/knowledge-control` (05995c6) against `main` (7658aa3): 12 commits,
36 files, +3480/−121. The change adds knowledge control to kb-index: a digest
(middle layer) in the frontmatter, a `digest`/`health` CLI pair, the `supersedes`
chain edge audited in `audit`, the digest verdict in the Stop block on all three
hosts, the plan-context citation line, the pilot over the four design notes, and
the doc trail. Roughly half the volume is the `roles/analyst` mirror (diff-verified
byte-identical to `skills/kb-index`).

Source of record: `docs/plans/2026-12-07-knowledge-control-specialist.md`, Design
D1–D11 and "Decisions taken by default" (no spec chain exists; the plan says so).
CODESTYLE.md is the style oracle. The independent spec-review report has not
landed yet (`docs/specs/` holds no `*knowledge-control*` file) — no predecessor
report existed for re-verification or dedup; the three prior `docs/specs/` reports
were swept for overlapping scenarios: none.

Evidence run live during the review: `kb.mjs health` → `verdict: pass` (4/4
fresh), `kb.mjs digest docs/codestyle-design.md` well-formed; the seven touched
test files re-run by this review — 252/252 pass.

**Outcome: worth a pass** — one worth-fixing finding (two records of the same
change disagree about one scenario), three notes, no blockers. The digest
contract itself held up: every D1–D11 claim I traced to code matched, the
fail-safe postures follow CODESTYLE §5, and the test mirror is discriminating
(byte-for-byte old-message pin, half-ordering pins, shape-2 distrust,
excluded-required failure).

**Converged: pass 1** — all four findings fixed on the branch (`c1cbabd`,
`54884a2`, `3e2537d`); the re-read of the fixed spots yields zero blockers and
zero worth-fixing findings; the full suite is 877/877, the two new tests
included.

## Change map

**Heart** — `skills/kb-index/scripts/lib/kb-core.mjs` + `scripts/kb.mjs` +
`lib/kb-fs.mjs`: the change's intent lives here (the digest grammar D2–D6, the
`digest`/`health` commands D7, the chain D8, the two-stage verdict). **Consequences**
— `hooks/lib/kb-gate-core.mjs` and its three host adapters (`kb-gate.mjs`,
`kb-gate-codex.mjs`, `extensions/kb-gate.ts`), `hooks/lib/plan-context-core.mjs`
(D9), the seven test files, `SKILL.md` + `references/digest.md`, `.kbindex.json`
(the pilot). **Glue** — the `roles/analyst` mirror, the registrations (README,
docs/skills.md, docs/hooks.md, docs/skill-index.md, extensions/README.md), the four
pilot digest blocks, the Evolution + A/B record in docs/kb-index-design.md, the
plan file itself. Not reviewed: none.

## Findings

| Location | Class | Severity | Direction |
|---|---|---|---|
| `hooks/lib/plan-context-core.mjs:355` | decisions | worth fixing | Pick one contract for the mixed scenario (approved plan + draft plan) and align the other two records |
| `extensions/kb-gate.ts:81` | naming | note | Rename `staleMessage` — it returns the combined gate block now |
| `skills/kb-index/scripts/kb.mjs:577` | structure | note | Split the statement jammed onto the `function recordsOf` line |
| `hooks/lib/plan-context-core.mjs:257` | error idioms | note | A cited path that does not exist is reported as `(none)` — skip it or name it differently |

All findings are live code. Directions, not patches:

1. **plan-context-core.mjs:355 — the mixed-plan scenario has three
   contradictory records.** `const digestLine = info.unapprovedPlans.length ?
   null : digestCitationBlock(projectDir, info.openPlans)` suppresses the
   citation line whenever *any* draft plan with open tasks exists, even though
   `digestCitationBlock` reads citations only from approved `openPlans`
   (spec-core's `flush()` puts draft plans in `unapprovedPlans` and never in
   `openPlans`). Scenario: an approved plan A with open tasks cites a stale
   `docs/x-design.md`; a draft plan B sits beside it — the line vanishes, and a
   fresh session reads the stale digest, exactly what D9 exists to prevent.
   The plan's D9 says the line fires "when an approved plan has open tasks";
   the code comment at :352–354 justifies only the per-plan rule ("an
   unapproved plan authorizes nothing, so *its* citations are not a reading
   list") — which passing `info.openPlans` already achieves; docs/hooks.md:402
   records the global rule ("with one present the line stays silent"). Impact
   is bounded — the Stop gate still enforces freshness at turn end — hence
   worth fixing, not a blocker. Direction: drop the `unapprovedPlans.length`
   guard (the code's own comment argues for that) and correct docs/hooks.md,
   or record the mixed-scenario silence as a plan amendment — one of the three
   records must move. The new tests pin single-approved and single-draft only;
   the mixed case is untested (the pre-existing "a draft beside an active
   approved plan" test shows the scenario is first-class in this hook).
2. **extensions/kb-gate.ts:81 — `staleMessage` now returns the whole block.**
   The function assembles index staleness *and* digests via `gateMessage`; the
   name says half of that. A reader of the settle wiring must open the body to
   trust the name. Direction: rename (e.g. `gateBlock`), matching the
   adapters' vocabulary.
3. **kb.mjs:577 — two statements on one line.**
   `function recordsOf(projectDir) {  let records = readIndex(projectDir);`
   jammed in the edit; every sibling function in the file opens one statement
   per line. Direction: restore the line break.
4. **plan-context-core.mjs:257 — a cited ghost is reported as `(none)`.**
   `digestVerdict` on a cited path that matches a required pattern but has no
   file returns state `none`, the path enters `below`, and the line tells the
   session to "read their bodies, not their digests" — a body that does not
   exist (a typo in a plan's backticks, or a document planned but not yet
   written). Direction: skip paths absent from disk, or split the wording so a
   missing document is named as missing, not as a reading-list item.

## Stale-impact pass — the diff against the existing suite

- **Re-run** — all re-run green by this review (252/252 across the seven
  touched files):
  - *Must* — `kb-gate.test.mjs` "byte-for-byte today's" message: the message
    assembly moved from the adapter into `gateMessage`; the pin moved with it
    and holds.
  - *Must* — `kb.mjs.test.mjs` shape-bump reuse test and the build-report
    assertions: shape 3 and the `digest:` line land on top of them; green.
  - *Should* — `kb-core.test.mjs` resolveRefs assertions (candidates/resolved
    arrays): the entries gained a `token` field; the assertions pin fields, not
    whole entries, so they still hold — and the new `token` mapping test pins
    the addition.
  - *Should* — `kb-fs.test.mjs` readConfig defaults: `digestRequired: []`
    added to the contract; the test was updated in the same diff.
- **May now lie** — none found. Examined and cleared: the candidates-only
  assertion at kb-core.test:197 (never pinned the whole entry), the empty-array
  deepEqual at :238, the search-tag assertions (pin `[digest]` only on fresh
  fixtures), the plan-context line-order assertions (the digest line's position
  is pinned by the new test itself).
- **No longer covered** — none: nothing deleted, no assertion weakened, no
  skip added. The old-message guarantee actually gained coverage (it is now
  pinned inside `gateMessage` too, host-independent).

## Set-aside — considered, not judged

- `bodyHeadings` re-implements the heading-outside-fence scan that
  `extractSections` and two anchor/gist functions already carry — the file's
  established idiom (four instances now); deriving from `extractSections`
  would allocate section texts for nothing.
- The kb-gate adapters parse `index.json` up to three times per Stop (guard +
  both verdicts) — cold path, and each verdict stays self-contained per the
  core contract; the guard also documents "nothing to trust".
- `buildReport`'s digest line counts excluded documents as `none` — the line
  is informational; the contract is scoped by `digestRequired`.
- `digestVerdict`'s mtime+size trust shares the index gate's same-tick/same-size
  blind spot — recorded in the plan's "Review focus"; not re-reported.
- The search `digest` tag reads the index and can lag an ungated edit — the
  same lag every face field has; the design accepts it.
- `digestCitationBlock`'s fence/inline-code extraction re-implements
  spec-core's — the hooks' per-file idiom.

## Fix record (2026-12-08)

- Finding 1 — `hooks/lib/plan-context-core.mjs` (`c1cbabd`): the
  `unapprovedPlans.length` guard is gone; the inline comment states the
  narrower rule (a draft contributes no citations — spec-core's `flush()`
  puts draft tasks into no file list). docs/hooks.md records the same
  contract. A mixed-scenario test (an approved plan with a stale citation
  beside a draft) pins the line.
- Finding 4 — same file, same commit: a cited path absent from disk is
  skipped before the verdict; a second test pins the ghost (a plan citing a
  stale note and a nonexistent `docs/ghost-design.md` names one document,
  not two).
- Finding 2 — `extensions/kb-gate.ts` (`54884a2`): `staleMessage` →
  `gateBlock`, all three sites; `check-extensions` holds.
- Finding 3 — `skills/kb-index/scripts/kb.mjs` (`54884a2`): the jammed line
  split; the mirror follows via compliance (`3e2537d`); `npm test` 877/877.

<!-- kb-weave:related -->
## Related

- related: [knowledge-control-specialist](../plans/2026-12-07-knowledge-control-specialist.md) — the plan is the review's declared source of record (D1–D11)
<!-- /kb-weave:related -->

Recurring: none (first `*-quality` report on this topic).
