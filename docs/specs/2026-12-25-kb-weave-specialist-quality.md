---
id: 2026-12-25-kb-weave-specialist-quality
status: draft
last-updated: 2026-12-25
---

# kb-weave — code review (quality) of the branch `feat/kb-weave`

- Date: 2026-12-25
- Diff: `origin/main...HEAD` — merge-base `643de9c`, tip `a65142e`, 134 commits; 349 files, +74 470 / −1 675 (98 live files +16 679; 251 generated mirror files +57 791)
- Plan of record: `docs/plans/2026-12-24-kb-weave-wave-followups.md` (approved; Tasks 17 and 18 open)
- Predecessor: no `*-quality` report for this topic; the branch review of 2026-12-24 lives as Task 18's list and landed in `f47ca72` — re-verified below
- Out of scope: the uncommitted working tree (performance monitoring — `hooks/lib/performance-optimizer.mjs`, `extensions/performance-monitor.ts`, `scripts/specialist-*.mjs`, the `package.json` scripts)

## Summary

The branch is a large, coherent body of work: the `kb-weave` skill (a wave as a unit — ledger, write gate, planner, queries, report, HTML view), a widened `kb-index` (shape 10, typed weave edges, entities, lint, suggest, export) and the hook carrier that puts the graph rule on the session's read path. Its own suites are green at the tip and the Task 18 fixes hold, but three blockers and twenty worth-fixing defects remain, and the tip is red on `node scripts/compliance.mjs`: commit `7c1b185` changed kb-weave sources and `kb-core.mjs` without regenerating the role mirrors, so fifteen drifted mirror copies stopped being mirrors and the committed knowledge map is stale.

### Change map

- **Heart** — `skills/kb-weave/**` (20 files) and `skills/kb-index/scripts/**` (22 files): the change's intent lives here, and every finding of substance is in these files.
- **Consequences** — `hooks/lib/**` (managed block, SessionStart reminder, the kb-gate link-pass verdict, `kbGraphBlock`), the three hook manifests, `scripts/compliance.mjs` (the knowledge-map parity gate), `scripts/roles.mjs`, `scripts/validator-exemptions.mjs`, `README.md`, `docs/hooks.md`, `docs/installation.md`, `docs/skills.md`, `docs/skill-index.md`, `skills/bootstrap/**`, `skills/dispatch/SKILL.md`; `extensions/kb-gate.ts` is unchanged — its divergence from the hooks is itself a finding.
- **Glue** — `roles/**` (251 generated mirror files), `docs/KNOWLEDGE-MAP.md` (generated), the three plan documents, the two review documents, the seven report artifacts the first wave wrote into, `.kbindex.json`, `.github/workflows/ci.yml`.

Not reviewed: none — every changed file is in the map, in a finding, or checked as a derived artifact; `roles/**` was compared byte-for-byte against its source rather than read, `docs/KNOWLEDGE-MAP.md` was compared with a fresh tracked-only render, and `kb-core.mjs` was read in the regions the change touches rather than end to end.

## Findings

Re-verified: 14 closed, 1 not closed, 0 regressions — Task 18's fifteen items re-proven at `a65142e` in the slices that own them; item 15 (documents follow) is closed except its edge-kind count, which `docs/guides/knowledge-indexes.md:125` still states as three.

| location | class | severity | direction |
|---|---|---|---|
| `skills/kb-weave/scripts/weave.mjs:1369` (`:98-105`, `:1309-1310`) | correctness | blocker | `main` forwards only `json/limit/prefix/candidates` to `cmdPlan`, so `plan --min-score` and `plan --siblings` — parsed, validated and read by `cmdPlan` — never arrive; the newest commit's two thresholds are silently inert and the usage block omits them. Forward both and add a CLI test. |
| `skills/kb-index/scripts/lib/kb-core.mjs:554-561` | decisions | blocker | `parseWeaveRegion` reads the nested `- evidence: <path>:<line>` line into `record.weaveEdges[].evidence`, which `writeIndex` serialises into `.kbindex/index.json` — the opposite of owner ruling 3, D8 and Task 13 item 3 ("kb-index's parser skips it, so no reference and no body text enters `index.json`") and of the documented shape `{ target, type, reason, anchor }` (`docs/kb-index-design.md:696`, `references/graph.md:83`). Keep the parser to the four contract fields and let `ledger sync` read evidence from the region, or amend the ruling and both documents. |
| `hooks/lib/managed-block.mjs:165-181` + `skills/bootstrap/SKILL.md:107-108` | correctness / decisions | blocker | The bootstrap skill promises "a symlink or a generated `CLAUDE.md` is never overwritten; `CLAUDE.md` gets a one-line pointer, never a second copy" and names this module as the mechanics; the CLI has no `lstat` and no pointer mode — `writeFileSync` follows a symlink into its target, and `apply CLAUDE.md` appends the full block. Implement both guards or delete the guarantee. |
| `skills/kb-weave/scripts/weave.mjs:318-348` | error idioms | worth fixing | `record --from-apply` consumes `changes`/`reciprocal` without reading `dryRun`/`written`, so a dry-run `apply --json` result is recorded as if it had been written (probe: `recorded: 1`, `bodyEdits` and `reciprocal` present, document untouched). Refuse a dry-run result. |
| `skills/kb-weave/scripts/weave.mjs:399-405` | correctness | worth fixing | `anchorsOf` matches `^#{1,6}` on trimmed lines without `fencedLines`, so a `# comment` inside a shell fence satisfies the anchor check and the edge is written with an href that resolves to nothing. Collect headings fence-aware (kb-core's rule) and memoise per target. |
| `skills/kb-weave/scripts/lib/weave-related.mjs:37-40` | correctness | worth fixing | `linkLabel` strips `]` and line breaks but not `[`, so a title like `Tasks [draft] list` renders as `[Tasks [draft list](…)` — an unbalanced label CommonMark does not parse as a link; the test at `weave-related.test.mjs:237` blesses it. Neutralise both brackets and update the expectation. |
| `skills/kb-weave/scripts/lib/weave-ledger.mjs:239-240` | correctness / decisions | worth fixing | `record` never computes `candidateDigest` or `planBytes` — it copies them from a decisions entry, and no reference names them as entry fields — so D10's `candidates-changed` re-entry cannot fire in the documented flow and `verify` prints `cost: plan n/a`. Derive both in `record`, or document them as required entry fields. |
| `skills/kb-weave/scripts/weave.mjs:811-833` | correctness | worth fixing | `verify` builds its edge list from `entry.accepted` only, so the reciprocal write D9 mandates (stored in `entry.reciprocal`, target never judged) is absent and the line prints `reciprocal 0 of N` for exactly the waves that wrote reciprocals. Build the list from the union `webEdges` already uses. |
| `skills/kb-weave/scripts/lib/weave-plan.mjs:64-81`, `:241-245` | correctness | worth fixing | `entityCandidates` never consults the already-linked set and the three candidate kinds are concatenated without dedupe, so a target the document already links is offered twice (probe: `[["docs/b.md","lexical"],["docs/b.md","entity"]]`), contradicting `references/waves.md:72` and double-counting in `precision@5`. Filter against `already` and dedupe by path. |
| `skills/kb-index/scripts/lib/kb-build.mjs:146-155` | needless work | worth fixing | `entities.json` holds only documents that have entities, so every entity-free document misses the reuse branch and is re-read and re-parsed on every build — the mtime gate this module exists for is defeated for most of a corpus while the report still prints `incremental: N of N reused`. Record the scanned paths in the artifact. |
| `skills/kb-index/scripts/lib/kb-build.mjs:217` | needless work | worth fixing | `collectBrokenLinks` calls `readConfig(projectDir)` inside the per-record loop: `.kbindex.json` is read and parsed once per document on every export and every compliance parity render. Hoist one read. |
| `skills/kb-index/scripts/lib/kb-fs.mjs:538-557` | error idioms | worth fixing | `readEntities` wraps everything in `try { … } catch { return null; }` with no size cap and no `warnDiscard`, although the module header promises a discarded artifact "warns once to stderr per project"; the `readSections` doc comment now sits above `writeEntities`. Give it the same verdict as its siblings and move the comment back. |
| `skills/kb-index/scripts/lib/kb-export.mjs:72-75`, `:126` | correctness | worth fixing | `renderKnowledgeMap` filters excluded records out of `recordsInMap` but `buildGraph` still emits edges whose `to` is an excluded path, and `hubsOf(records, graph)` ignores its `records` argument — so an excluded document appears under `## Hubs` and its edges inflate the totals (six mention edges to the excluded `docs/KNOWLEDGE-MAP.md` are already counted in this repo's 733/556). Drop edges whose target is not a canonical record of the map. |
| `skills/kb-index/scripts/lib/kb-export.mjs:166-172` | correctness | worth fixing | `cmdExport` passes `collectBrokenLinks`, which skips only excluded records (audit also skips `record.mirrorOf`), so the map's `## Broken links` would list the same dead link once per mirror copy. Filter to canonical paths inside the renderer. |
| `skills/kb-index/scripts/lib/kb-lint.mjs:101` | correctness | worth fixing | A scoped `lint docs/plans` runs `duplicateIds(records)` over the scoped subset while `unresolvedRelationTokens` already takes `corpusRecords`, so a collision whose partner sits outside the prefix is silently dropped (probe: full lint reports two `duplicate-id`, scoped reports none). Run the check over the corpus pool and filter the paths to the scope. |
| `hooks/lib/agents-block-core.mjs:28`, `:30` | correctness / decisions | worth fixing | The injected SessionStart line tells the session `node hooks/lib/managed-block.mjs apply AGENTS.md` — a repo-relative path that exists only inside the plugin (a consumer repository gets `Cannot find module`), and it addresses "your consent" to the model rather than the repository owner, so a session can read it as permission to write into the owner's file. Name the plugin-anchored command (as `docs/hooks.md:538` does) or only the bootstrap skill, and make the owner's decision explicit. |
| `hooks/lib/managed-block.mjs:32` | correctness | worth fixing | The block every adopting repository commits says "Code symbols and calls: the codemap skill" — there is no `codemap` skill among the 36 (`git ls-tree -d HEAD skills/`); the code map is `skills/change-impact/scripts/codemap.mjs`. Name the owner or drop the line. |
| `hooks/lib/managed-block.mjs:116` | correctness | worth fixing | Overlap detection needs both `## Related` and `kb.mjs related` in the file; an `AGENTS.md` that states the rule in its own words gets the framework block appended over it, which the bootstrap skill says never happens. Widen the test or qualify the promise. |
| `extensions/kb-gate.ts:56` | correctness | worth fixing | The pi/omp gate imports `digestStaleness, gateMessage, gateScope, indexStaleness` and never calls `linkPassStaleness`, so the new blocking verdict is silently skipped on two hosts while the file's comment claims the same text on every host. Wire the third half or state the divergence. |
| `roles/**/kb-index/scripts/lib/kb-core.mjs`, `roles/**/kb-weave/**`, `docs/KNOWLEDGE-MAP.md` (commit `7c1b185`) | correctness | worth fixing | The commit changed kb-weave sources and `kb-core.mjs` without `compliance --fix`: five `kb-core.mjs` mirrors and the kb-weave mirrors are stale, `compliance` exits 1, and because a mirror is marked only on an equal content hash (`kb-mirrors.mjs:38-58`) the fifteen drifted copies stop being mirrors — a fresh index counts 296 canonical documents instead of 281 and 733 edges instead of 718, and the committed map is stale. Regenerate the mirrors, then `kb.mjs export --write`. |
| `README.md:153`, `:231`; `docs/installation.md:62-65`, `:198-200` | docs | worth fixing | The new hook is missing from both enumerations and the counts are stale (`hooks.json` registers 15 hooks; README says "all fourteen"; installation says 13 for MiniMax). Add it and update the counts — compliance already fails on the README omission. |
| `skills/kb-weave/SKILL.md:74` vs `references/decisions.md:53-55` | decisions | worth fixing | SKILL.md says a path token "resolves to nothing"; `apply` resolves an exact path and a path without its extension, as decisions.md documents. Align SKILL.md with the code. |
| `skills/kb-weave/references/decisions.md:60`, `references/edits.md:11-13` | decisions | worth fixing | `7c1b185` switched the rendered link text to title → id → slug and made `apply` always write an evidence line, but both references still say "never a title" / "id or path as the text" and describe the region without the evidence line. Update both. |
| `docs/guides/knowledge-indexes.md:125` | docs | worth fixing | The guide says the index holds "three edge kinds" and never mentions `weave` (`buildGraph` emits four), and its config table omits `knowledgeGraph`, `docTypes`, `statuses` and `entityFields` — the one Task 18 item that is not closed. Refresh both. |
| `docs/skills.md:685` | docs | worth fixing | The tour says `apply` writes "typed frontmatter edges (`related`, `depends_on`, …)"; the tool writes typed edges into the marked `## Related` region and only `doc-type`/`status` into frontmatter. Say so. |
| `docs/specs/*-quality.md`, `docs/specs/*-arch.md` (7 files) | decisions | worth fixing | The first wave appended `<!-- kb-weave:related -->` regions after each report's terminal `Recurring:` line, so those reports no longer end with the line the report contract fixes as final. Place the region above the terminal line, or teach the applier about report-class documents. |
| `hooks/lib/agents-block-*.mjs`, `hooks/hooks*.json`, `docs/hooks.md`, `hooks/README.md`, `skills/bootstrap/SKILL.md` (commit `a65142e`) | decisions | worth fixing | The commit writes files no open task declares: Tasks 17 and 18 are the open ones and neither lists them (Task 18's `- Files:` covers `hooks/lib/managed-block.mjs` only), while the approved plan keeps edits inside the open tasks' file lists. Task 18's own work landed in `f47ca72` without a `- Done:` line, and Task 17 (the full-suite gate) is open with the suite red. Record the scope and close what landed. |
| `package.json:3`, `plugin.json`, `.claude-plugin/plugin.json`, `.zcode-plugin/plugin.json`, `.claude-plugin/marketplace.json` | decisions | note | All five stay at `0.66.1`, byte-identical to `origin/main`, although the branch adds a skill and a hook and CODESTYLE §8 asks for a minor bump in all five. Bump, or record that the release commit owns it. |
| `skills/kb-weave/scripts/weave.mjs:714`, `:729`, `:738`, `:1200` | structure | note | Four `spawnSync` calls without `windowsHide: true` (CODESTYLE §4). |
| `skills/kb-weave/scripts/weave.mjs:519`, `:571` | dead weight | note | `wantedReciprocals` is filled and never read. |
| `skills/kb-weave/scripts/lib/weave-ledger.mjs:309-334` | structure | note | The `entryFindings` JSDoc sits above `edgeFindings`; `entryFindings` at `:397` has none. |
| `skills/kb-weave/scripts/weave.mjs:1239-1244` | correctness | note | A page written outside the project keeps project-root-relative hrefs, so every node and edge link on it is dead. |
| `skills/kb-weave/scripts/lib/weave-plan.test.mjs:25` | tests | note | Nine calls pass a `coverage:` input `planWaves` no longer reads; the helper reads as a live contract. |
| `skills/kb-index/scripts/kb.mjs:45`, `:47`, `:51`, `:71`, `:89`, `:98`, `:100` | dead weight | note | Seven imported symbols are unused (`markMirrors` and `sizeOf` are new on this branch). |
| `skills/kb-index/scripts/lib/kb-core.test.mjs:61-80` | tests | note | The region-parser fixture has no evidence line and no `<>` destination, so it passes with and without the leak in the second blocker. |
| `skills/kb-index/scripts/lib/kb-build.test.mjs:38-47` | tests | note | Writes a placeholder fixture nothing reads and asserts `reused === 2` on documents that are re-read. |
| `skills/kb-index/scripts/lib/kb-lint.mjs:16`, `:155-157` | docs | note | The `dead-link` rule says "names no document and no file" but skips every non-`.md` target and never checks the disk. Word the rule as it behaves. |
| `skills/kb-index/scripts/lib/kb-export.mjs:29` | duplication | note | `hubsOf`'s `records` parameter is unused and its ranking duplicates `hubDocuments` (`kb-core.mjs:2341-2366`); a hub-rule change must be applied twice. |
| `skills/kb-index/scripts/kb.mjs:734-756`, `:975` | error idioms | note | `suggest --emit-patch` returns before the index-divergence stamp and `cmdLint` never stamps, although both read the index as held. |
| `hooks/lib/kb-gate-core.mjs:125` | needless work | note | `linkPassStaleness` recomputes `indexDivergence` (and re-reads config and index) although the adapter already computed it — the corpus pass runs twice per Stop. |
| `hooks/lib/agents-block-core.mjs:27-30` | correctness | note | In the overlap case the reminder claims "the rule is not loaded" although `apply` refuses forever; a malformed-marker file is routed to `report`, which does not explain the markers. |
| `scripts/compliance.mjs:1676-1690` | structure | note | The roles check stops at the first stale file per role, so a tree with many stale mirrors needs one run per file to see them all. |

## Verdict

**rework required** (scale: clean / worth a pass / rework required). Three blockers, twenty worth-fixing findings, and the tip is red on the repository's own gate: `node scripts/compliance.mjs` exits 1 with five stale mirrors, a stale knowledge map and the README hook omission.

### Impact zone — what the diff does to the existing suite

**Re-run** (all green at `a65142e` in this environment)

- `skills/kb-weave/scripts/weave.mjs.test.mjs` — Must (91 tests pass; the first, fourth, fifth and eighth findings change its subject)
- `skills/kb-weave/scripts/lib/weave-{plan,related,ledger,apply,report,query,graph}.test.mjs` — Must (34 pass in the read slice; the sixth, seventh and ninth findings change expectations)
- `skills/kb-index/scripts/kb.mjs.test.mjs`, `lib/kb-{core,build,export,lint,fs,entities}.test.mjs` — Must (the second, tenth, eleventh, twelfth, thirteenth, fourteenth and fifteenth findings)
- `hooks/lib/{managed-block,agents-block-reminder,kb-gate-core,kb-gate,kb-gate-codex,kb-gate-minimax,plan-context-core,hooks-manifest}.test.mjs` — Must (133 pass; the third, sixteenth, seventeenth, eighteenth and nineteenth findings)
- `scripts/compliance.test.mjs` — Should (62 pass, including the new map-parity test)

**May now lie**

- `skills/kb-index/scripts/lib/kb-build.test.mjs:47` — Must: `reused === 2` on documents that are re-read from disk
- `skills/kb-weave/scripts/weave.mjs.test.mjs:1122` — Must: encodes the evidence field the owner ruling forbids
- `skills/kb-weave/scripts/lib/weave-related.test.mjs:237-253` — Must: blesses an unparseable link label
- `skills/kb-weave/scripts/lib/weave-plan.test.mjs:288-296` — Must: blesses a duplicate candidate
- `skills/kb-weave/scripts/lib/weave-plan.test.mjs:25,75,108,135,154,163,171,301` — Should: a dead `coverage:` input reads as a live contract
- `skills/kb-weave/scripts/weave.mjs.test.mjs:42,49,71,85,446,741` — Should: the `plan` CLI tests never pass the two new flags, so they read as coverage while the flags are inert
- `extensions/kb-gate.ts:75` — Should: the comment claims one text on every host while the pi gate skips a verdict
- `scripts/copy-skills.test.mjs:63,83` — Optional: fails here because `copy-skills.sh` finds no `node` on PATH; not a branch regression

**No longer covered**

- `readEntities`/`writeEntities` (`kb-fs.mjs:542-557`) — Should: no test for a corrupt, foreign or oversized artifact
- The parser's `<>`-destination branch and the rule that a nested evidence line is not parsed — Must once the second blocker is fixed
- `verify`'s `network:` / `precision@5:` / `cost:` lines at CLI level — Should (the seventh and eighth findings)
- `weave graph --wave --html` — Optional

## Next actions

1. Fix the three blockers, each with a regression test in the module's own test file: forward `minScore`/`siblings` in the `plan` dispatch; keep `evidence` out of `index.json` (or amend ruling 3, D8 and the two shape documents); give `managed-block.mjs` a symlink refusal and a `CLAUDE.md` pointer mode, or delete the guarantee the bootstrap skill makes.
2. Turn the tip green: `node scripts/compliance.mjs --fix`, then `node skills/kb-index/scripts/kb.mjs export --write`, then add `agents-block-reminder` to the README and installation enumerations and correct the counts.
3. Fold the worth-fixing findings into the plan (Task 18's list is their natural home) and close Task 18 with a `- Done:` line; record the scope of `a65142e` under a task, or move it.
4. Re-review against this report after the fixes; the loop's terminal marker belongs to that pass.

## Set aside

- The uncommitted performance work in the working tree — not part of the branch, not reviewed.
- `docs/specs/*` reports failing `skills/review-code/scripts/check-report.mjs` for missing `## Summary` / `## Verdict` / `## Next actions` — pre-existing (those reports predate the report core), not a branch regression.
- The local `.kbindex/` (gitignored, written 2026-12-23) — a local artifact; `compliance` builds its own tracked-only index, so the map verdict does not depend on it.
- Console encoding noise and formatting preferences — not judged.

Recurring: decisions, correctness, docs
