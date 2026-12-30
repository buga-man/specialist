---
id: kb-weave-wave-followups
children: []
status: approved
last-updated: 2026-12-30
---

# kb-weave — the second wave: what the field report asks for (implementation plan)

- Date: 2026-12-24
- Status: **approved** by the owner on 2026-12-24 — 20 of 21 tasks are closed; Task 17 (the full-suite gate and the second measured wave on an external corpus) is still open. Task 19 was added on 2026-12-25 at the owner's instruction (fix every finding of the second branch review) and is closed with Task 18. Every phase has run; only Task 17 stays open.
- Source of record: `docs/reviews/2026-12-24-kb-weave-wave-field-report.md` — §2 the evidence of the first large wave, §3 the proposals P1–P7, §4 the owner's open questions, §5 visibility and use, §6 the second pass (corrections C-1…C-6, observations O-17…O-31, proposals P8–P10).
- Specs: none — the field report is the source of record; the same conscious deviation from the `implementation-plan` precondition the two 2026-12-23 plans take.
- **Depends on:** `docs/plans/2026-12-23-kb-weave-specialist.md` (Task 11 closed, merged in #74) and `docs/plans/2026-12-23-kb-link-graph-specialist.md` (Task 16 closed, merged in #74). Both are `approved`; this plan is a satellite of the first and edits the files it created.
- Repository: specialist
- Branch: from `feat/kb-weave` **after Task 11 is committed**, or from `main` once both branches are merged. The file lists below were read from the working tree of `feat/kb-weave` on 2026-12-24 — re-check them against the committed state before the first task.
- Execution: one task = one commit, in phase order. Phases A and B need nothing but the approval of this plan; Phase C waits for decisions 6 and 7; Phases D–F wait for the rest.
- Ambiguity: on an ambiguity the Design section does not cover — halt and ask. Silence is not an option.
- Blast-radius class: **standard, and the tool writes documents.** The review surface is the git diff; every wave is one commit.
- Green on the branch tip: every task's own tests pass at its commit. `npm test` as a whole carries the five failures `main` already has on macOS (the `/var` → `/private/var` tmpdir symlink), so a task verifies "no new failure", not "exit 0". **Two derived artifacts go red on any corpus change:** the committed knowledge map (regenerate with `kb.mjs export --write`) and the role mirrors plus `docs/skill-index.md` (regenerate with `node scripts/compliance.mjs --fix` after the sources are committed).
- Owner ruling already given (2026-12-24): the HTML view of the web is **saved — committed to the repository**, with deterministic bytes and a parity check (field report §4).

## Decisions the owner must make

Each names what it blocks and the recommendation this plan is written around. Phases A and B are blocked by none of them (decision 5 only fixes what Task 2 prints); decisions 6 and 7 gate Phase C, the rest gate Phases D–F.

1. **Protocol edges** (§4.1) — does `сигнал → inbox/README.md` count toward degree, or is it another field? **Ruling (2026-12-24):** an edge with `provenance: protocol`, excluded from the hub ranking. Blocks Task 13.
2. **Section-anchored targets** (§4.2) — `path#heading` in `## Related`? **Ruling (2026-12-24):** yes, with an anchor-existence check in `apply`; kb-index already drops the fragment when it resolves a link, and the typed edge keeps it. Blocks Task 13.
3. **Evidence in the block or only in the ledger** (§4.3) — **Ruling (2026-12-24):** both. The ledger keeps `path` + `line` (never a quote — C-6); the `## Related` block shows the same reference as a nested `  - evidence: <path>:<line>` line under the edge, which kb-index's parser skips, so no reference and no body text enters `index.json`. `verify` quotes the line from the file at report time. Blocks Task 13.
4. **Reason language** (§4.5) — **Ruling (2026-12-24):** the document's language; the tool's own lines stay English. Blocks Task 13.
5. **Taxonomy on a foreign corpus** (§4.6) — **Ruling (2026-12-24):** a wave may start without `docTypes`/`statuses`; `apply` prints one explicit line ("taxonomy not configured — no doc-type/status written") and the first wave records the vocabulary as a **proposal**. Blocks nothing; lands in Task 2.
6. **Portable ledger** (§4.7) — **Ruling (2026-12-24):** yes, and the committed truth is the `## Related` blocks: `weave ledger sync` rebuilds the accepted edges from them, an export file carries the rejection memory. Blocks Task 10.
7. **Symmetric edges** (§4.8) — **Ruling (2026-12-24):** written to **both** sides in one `apply`. The reciprocal line is *added* to the target's `## Related` region (never a replacement), the decision that wrote it records `reciprocal: [{ to, type, reason }]` on its own ledger entry and the target is **not** marked judged, the write goes only to a canonical non-excluded target, and `verify` names every document written outside the batch. Blocks Task 9.
8. **The injected line's condition** (§5.6) — **Ruling (2026-12-24):** only when the repository really holds typed edges — the ledger file or the `weave-edges.json` marker `build` writes — so a fresh corpus stays silent and the hook stays two `existsSync` calls. Blocks Task 14.
9. **A committed wave report** (new) — `verify --out docs/reviews/<date>-<topic>-wave.md`? **Ruling (2026-12-24):** yes; the wave's review surface becomes a file next to the wave commit, not only stdout. Blocks Task 14.
10. **The `AGENTS.md` / `CLAUDE.md` carrier** (§5.7) — **Ruling (2026-12-24):** build it, as its own task, with the owner's explicit consent per repository; until then the hook line alone carries the policy. Blocks Task 16.

## Constraints

Only what shapes the code. Sources: `CODESTYLE.md`, `docs/kb-index-design.md` §12, the Constraints sections of the two 2026-12-23 plans, the gates.

- Zero npm dependencies, ESM, imports with the `node:` prefix (CODESTYLE §4). Pure cores, I/O in the file layer; `kb-core.mjs` grows by wiring lines only — new pure logic goes into new lib files.
- **Node 18 is the floor** (`ci-gate-node-18`). No `toSorted`, `Object.groupBy`, `import.meta.dirname`, RegExp `v`.
- **The skill writes documents**: dry-run is the default of every writing command, `--write` is explicit, one wave is one commit, the report quotes every body edit.
- **Never silent.** No existing claim is deleted, reworded or reordered; the need becomes a finding with both sides quoted. Task 2 extends the rule to the `## Related` region itself.
- **No body text in derived stores.** The ledger keeps paths, types, one-line reasons, `path:line` references and edit kinds — never prose, never digest facts. Evidence is a reference, never a quote (C-6).
- **The weave ledger stays its own file** (`.kbindex/weave-ledger.json`), derived and erasable; `clean` removes it. A portable export (Task 10) is a committed artifact written to an explicit path, never a second ledger inside `.kbindex/`.
- **`.kbindex/` is the only directory the CLIs write** (`docs/kb-index-design.md` §12), with one existing exception (`kb.mjs export --write`). This plan adds two more, both under an explicit flag and both recorded in the design document's evolution section: the committed wave report (Task 14) and the HTML view (Task 15). Task 16 writes into a **foreign repository's own files** and is gated by the owner's consent.
- **`docs/kb-index-design.md` is in `digestRequired`** (`.kbindex.json`): every task that edits it refreshes its digest in the same commit — `node skills/kb-index/scripts/kb.mjs digest docs/kb-index-design.md` prints the stamp to paste into `digest-of` — or `kb.mjs health` fails.
- Mirrors (`roles/**`) are never edited; they follow through `compliance --fix`. An excluded document is never read beyond its metadata, and after Task 3 never becomes the target of an edge.
- F-10: a skill may not cite another skill's `scripts/` path. `kb-weave`'s SKILL.md and references name `kb.mjs` only in the placeholder form `<kb-index-skill-dir>/scripts/kb.mjs`.
- Budgets: `skills/kb-weave/SKILL.md` ≤ 220 lines and 13 KB (143 lines today); the description ≤ 300 characters and no colon-space.
- Tests: `node --test` with `node:assert/strict`, no mocks; adapters spawn the real script over a `mkdtempSync` repository cleaned on exit (CODESTYLE §6). New tests go into the test file of the module they cover.
- Exit codes: 0 success, 2 usage, 1 runtime (CODESTYLE §5). A finding is in the output or the JSON, never in the exit code.
- `.spec-gate`: this plan is approved; its open tasks define the editable scope, and a task closes with an explicit `- Done: <commit>` line — a checkbox is progress, not closure.
- Commits: `type(scope): message` (CODESTYLE §8). Documents are English.

## Design — the contracts this plan builds

D1. **A wave is a unit.** Every ledger entry carries `wave` — a monotonic integer, no timestamps, so the byte-identical rewrite contract stays. `record --wave <n>` stamps it (default: the highest existing wave + 1), `verify [--wave <n>]` scopes the report (default: the highest wave present), `apply` without a decisions file applies the last wave only. The on-disk marker goes to `schema: 2`; `parseLedger` accepts 1 (entries read with `wave: null`, treated as wave 0) and 2, anything else is corrupt.

D2. **The ledger may not hold what the tool would refuse.** `record` runs the same `entryFindings` as `apply` over every incoming entry and refuses an entry that carries a finding — the document stays in the working set. A reason is mandatory and one line: an empty reason is an `empty-reason` finding, a reason over 240 characters is a `long-reason` finding, and neither is written.

D3. **Nothing is removed silently.** `apply` diffs the existing marked region against the block it is about to write and reports every line the new block drops as a `removed-edge` finding — and then does **not** write that document, so a shrinking list never deletes a committed edge behind the owner's back. An append into a document whose last line is inside an open fence is refused (`open-fence`).

D4. **The target rule.** An edge resolves to a **canonical** document: a mirror target resolves to its source (`canonicalPath`), an excluded target is a finding (`excluded-target`), an unknown or ambiguous target stays `unresolved-target`. `resolveTarget` resolves ids and slugs over records without `mirrorOf`, so a mirrored id is never ambiguous.

D5. **A decision carries the hash it was judged at.** `plan --json` prints each document's `hash`; a decisions entry may carry `judgedHash`. `apply` refuses an entry whose `judgedHash` differs from the index record's hash (`stale-decision`) unless `--force` is given; `record` refuses when `indexDivergence` is non-null and offers `--rebuild`. The documented order becomes **judge → apply → record → verify**; a wave whose ledger entries are missing is a finding, never "Wave over 0 judged document(s)".

D6. **The wave's own accounting.** `apply --write --json` is the machine-readable record of what was written; `record --from-apply <file|->` persists it as `bodyEdits` (kind and one-line summary, never the text). `verify` quotes from `git diff HEAD --` — staged **and** unstaged — and says so when no diff is available instead of quoting nothing.

D7. **The verdict separates the wave from the baseline.** The wave fails only when **its own** edges break; the corpus's pre-existing broken links are a named baseline finding with counts by class. `audit` stops reading the bodies of excluded records and of mirrors and reports `excludedDocuments` beside `documents` and `canonicalDocuments` — a new field, never a redefinition.

D8. **The block is the committed truth, and its grammar is fixed.** A `## Related` line is `- <type>: [<token>](<href>) — <reason>`, where `<token>` is the target's id else its slug (never a title) and `<href>` is relative to the document's directory. `build` parses the marked region into `record.weaveEdges` (`{ target, type, reason, anchor }`), bumps `INDEX_SHAPE_VERSION` to 10, and `buildGraph` emits them as kind `weave` (weight 1 in `shortestPath`, like a resolved relation). One line, one grammar, one parser on both sides — no hidden comment tail. The evidence reference of an edge (Task 13) is a nested bullet inside the region and is **not** parsed: the index stays free of body text and of file references.

D9. **One model, three renders.** `weave neighbors|explain|context` answer over ledger and index; kb-index's `related|path|graph|backlinks|search` carry the typed edges after D8; the HTML view is a pure renderer over the same model. A symmetric edge (`related`, `decisions`) is written to **both** sides in one `apply` (owner ruling): the reciprocal line is added to the target's region, recorded as `reciprocal` on the target's ledger entry, and never marks the target judged.

D10. **Measurement is part of the wave.** `verify` prints a `network:` block, a `precision:` line with the rejection classes, and a `cost:` line. The candidate set of a judged document is stored as a digest, so a document re-enters the working set when its **candidates** change even though its own hash did not.

## Tasks

### Phase A — the wave as a unit, and the write gate

### Task 1: a wave is a unit — identity in the ledger, scope in the commands
- Source: O-18, P8, D1
- Files: `skills/kb-weave/scripts/lib/weave-ledger.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.test.mjs`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-weave/scripts/lib/weave-report.mjs`, `skills/kb-weave/scripts/lib/weave-report.test.mjs`, `skills/kb-weave/SKILL.md`, `skills/kb-weave/references/waves.md`, `roles/**`
- Do:
  1. `normalizeEntry` carries `wave` (an integer ≥ 0, or null); `serializeLedger` writes `schema: 2`; `parseLedger` accepts 1 and 2 (a v1 entry reads with `wave: null`).
  2. `record [--wave <n>]` stamps every incoming entry and prints the wave it stamped; without the flag it uses the highest existing wave + 1. A re-record of a path keeps its wave unless the flag says otherwise.
  3. `verify [--wave <n>]` renders that wave (default: the highest present); the Summary names the wave and the ledger's history, and the findings and the quotes are scoped to it.
  4. `apply` without a decisions file applies the last wave's entries only, and says which wave; `apply <file>` is unchanged.
  5. `plan` prints, for a document that carries an older decision, `previous: { wave, accepted, rejected }` — a re-judge starts from what is already known.
  6. SKILL.md and `references/waves.md` follow; a regression test per behaviour.
- Interfaces: every later task scopes its report to a wave; Task 2's validation and Task 5's body edits ride on the same entry.
- Risk: a schema bump makes a v2 ledger unreadable by an older plugin — `parseLedger` accepting 1 keeps a downgrade readable in the other direction, and a v2 file on an old plugin reads as corrupt and is rebuilt (the documented fail-safe).
- Revert: `git revert` the commit.
- Verify: `node --test skills/kb-weave/scripts/weave.mjs.test.mjs skills/kb-weave/scripts/lib/weave-ledger.test.mjs skills/kb-weave/scripts/lib/weave-report.test.mjs` → pass; a two-wave fixture: `verify` names wave 2 and lists only wave 2's documents; `apply` without a source touches only wave 2's documents.
- Commit: `feat(kb-weave): a wave is a unit — the ledger carries it, verify and apply scope to it`
- Done: a39b7b1, 49c5b50. The six weave suites pass (68 tests); `skill-size` and `compliance` report no finding; a two-wave fixture names wave 2 in `verify` and applies only wave 2 without a decisions file. The ledger's marker is `schema: 2` and a v1 ledger still reads with `wave: null`.

### Task 2: the write gate refuses what it must
- Source: O-21, O-22, O-23, O-27, O-31, P8, P9, D2, D3
- Files: `skills/kb-weave/scripts/lib/weave-ledger.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.test.mjs`, `skills/kb-weave/scripts/lib/weave-related.mjs`, `skills/kb-weave/scripts/lib/weave-related.test.mjs`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-weave/references/decisions.md`, `skills/kb-weave/references/edits.md`, `roles/**`
- Do:
  1. Reasons: `entryFindings` reports `empty-reason` (an accepted edge or a rejected candidate without a reason) and `long-reason` (over 240 characters); `apply` writes no such edge.
  2. `record` runs `entryFindings` — with the project's `docTypes`/`statuses` — over every incoming entry and refuses an entry that carries a finding: it is not merged, the path is reported, the document stays in the working set.
  3. Removal: `applyRelatedBlock` returns the lines the new block would drop from an existing region; `apply` reports each as a `removed-edge` finding and does **not** write that document.
  4. Open fence: an append into a document whose last line is inside a fence is refused (`open-fence`) — the block would be invisible and would change the fence balance every gate reads.
  5. Dry-run shows the block: `apply` and `apply --json` print the rendered lines of the region they would insert or replace, so the judge sees the block before `--write`.
  6. Taxonomy silence: when `docTypes`/`statuses` are empty and the entry carries metadata for them, `apply` prints one explicit line ("taxonomy not configured — no doc-type/status written") beside the finding.
  7. A test per rule; the references follow.
- Interfaces: Task 4's `judgedHash` guard is the same shape of refusal; Task 8's parser reads the grammar this task fixes.
- Risk: every refusal must name the document and the rule — a silent skip would be worse than the defect.
- Revert: `git revert` the commit.
- Verify: `node --test skills/kb-weave/scripts/lib/weave-ledger.test.mjs skills/kb-weave/scripts/lib/weave-related.test.mjs skills/kb-weave/scripts/weave.mjs.test.mjs` → pass; a fixture where a re-judge drops an edge → `apply` reports `removed-edge` and writes nothing.
- Commit: `fix(kb-weave): the write gate refuses what it must — reasons, removals, open fences, unvalidated records`
- Done: 96fdea6, 1829722. The six weave suites pass (74 tests); `skill-size` and `compliance` report no finding. An empty or over-long reason is a finding and is not written; `record` refuses an entry that carries a finding, so the document stays in the working set; a block that would drop a committed line stops the document (`removed-edge`); an append into an open fence is refused (`open-fence`); the dry-run prints the block it would write.

### Task 3: an edge points at a canonical document
- Source: O-19, O-20, D4
- Files: `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`, `skills/kb-weave/references/decisions.md`
- Do:
  1. `apply`'s resolver maps a mirror target to its canonical source and refuses an excluded target (`excluded-target`); an unknown or ambiguous target stays `unresolved-target`.
  2. `resolveTarget` resolves ids and slugs over records without `mirrorOf` (a mirror hit maps to its source), so a mirrored id is never ambiguous; `kb.mjs related|path|digest|suggest|backlinks` follow through `targetOf`.
  3. `references/decisions.md` states the rule and the token form: id, else slug, else path — and that a path token is valid (the contradiction O-3 names).
  4. A fixture with a mirror group and an excluded document.
- Interfaces: Task 8's typed edges resolve through the same function.
- Risk: `resolveTarget` serves every CLI command — an id that named a mirror now resolves to the source. That is the canonical view `buildGraph({ canonical: true })` already takes for edges.
- Revert: `git revert` both commits.
- Verify: `node --test skills/kb-index/scripts/lib/kb-core.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs skills/kb-weave/scripts/weave.mjs.test.mjs` → pass.
- Commit: `fix(kb-index): resolveTarget resolves over canonical documents` + `fix(kb-weave): an edge never points at a mirror or an excluded document`
- Done: 6f4776a, e2308c3, 6898768. The kb-index and kb-weave suites pass (408 tests); `compliance` reports no finding. `resolveTarget` resolves ids and slugs over the records without `mirrorOf` and maps a mirror path to its source, so a mirrored id is never ambiguous; `apply` refuses an excluded target (`excluded-target`) and writes the canonical source for a mirror token; `references/decisions.md` states the rule and that a path token is valid for a weave edge (a frontmatter relation field still tokenizes on `/`).

### Task 4: the judged hash and the two guards
- Source: O-11, O-24, P6.2, D5
- Files: `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-weave/scripts/lib/weave-plan.mjs`, `skills/kb-weave/scripts/lib/weave-plan.test.mjs`, `skills/kb-weave/SKILL.md`, `skills/kb-weave/references/waves.md`, `roles/**`
- Do:
  1. `plan --json` prints `hash` per document; the text form prints the short hash beside the path.
  2. A decisions entry may carry `judgedHash`; `apply` compares it with the index record's hash and refuses a mismatch (`stale-decision`) unless `--force`; an entry without `judgedHash` is accepted and reported once.
  3. `record` computes `indexDivergence` and refuses when it is non-null, naming the changed/added/missing counts and the fix; `--rebuild` runs `build` first and then records.
  4. `verify` renders from the ledger; a wave with no entries is a finding ("no decisions recorded for wave N — run record") instead of "Wave over 0 judged document(s)".
  5. SKILL.md's flow becomes judge → apply → record → verify → report; `references/waves.md` follows.
- Interfaces: the guard `plan` already has (`weave.mjs` `indexDivergence`) is the one `record` reuses.
- Risk: a guard that fires too often becomes noise — `--rebuild` is the escape, and it says what it did.
- Revert: `git revert` the commit.
- Verify: apply → record without verify → the guard fires or rebuilds, never a silently stale hash; `node --test skills/kb-weave/scripts/weave.mjs.test.mjs skills/kb-weave/scripts/lib/weave-plan.test.mjs` → pass.
- Commit: `fix(kb-weave): the write path carries the judged hash and refuses a diverging index`
- Done: 993426e, 40d66ba. The six weave suites pass (79 tests); `compliance` reports no finding. `plan --json` prints each document's hash; a decisions entry may carry it as `judgedHash` and `apply` refuses a mismatch (`stale-decision`) unless `--force`, reporting an entry without one once; `record` refuses while the index diverges from the files and `--rebuild` builds and records in one step; a wave with no recorded decisions is a finding in `verify`.

### Phase B — the wave's own accounting and verdict

### Task 5: the report quotes what apply wrote
- Source: O-10, O-25, P6.1, D6
- Files: `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.test.mjs`, `skills/kb-weave/scripts/lib/weave-report.mjs`, `skills/kb-weave/scripts/lib/weave-report.test.mjs`, `skills/kb-weave/references/edits.md`, `roles/**`
- Do:
  1. `apply --write --json` prints the result it already computes — `changes` with the added fields, the related action and the rendered lines; `record --from-apply <file|->` merges it into the entries as `bodyEdits` (`kind: "related-block" | "frontmatter"`, `summary`: the action and the number of lines or the field names). The ledger keeps kinds and one-line summaries, never the text.
  2. `verify` derives the edited set from the ledger **and** from `git diff HEAD --name-only`; the quotes come from `git diff --no-color -U0 HEAD -- <paths>` — staged and unstaged.
  3. When no diff is available (no git, everything committed, nothing changed) the report says `body edits: N (no diff available — quotes omitted)` instead of quoting nothing.
  4. The report quotes the inserted block — the first two added lines per document — which is what "the report quotes every body edit" meant.
- Interfaces: `bodyEdits` is the input of the wave-delta page (Task 15).
- Risk: `git diff HEAD` on a repository without commits fails — the command answers "no diff available", never an error.
- Revert: `git revert` the commit.
- Verify: a fixture wave over a git repository → the report quotes the inserted blocks; after `git add` the quotes survive; after a commit the report says no diff is available.
- Commit: `fix(kb-weave): the wave report quotes what apply wrote — body edits from the apply result, diffs from HEAD`
- Done: 5b30b8c, fd0a97d. The six weave suites pass (81 tests); `compliance` reports no finding. `record --from-apply` turns an `apply --write --json` result into the ledger's `bodyEdits`; `verify` quotes from `git diff HEAD` (staged and unstaged) and says `no diff available — quotes omitted` when there is none; a `related-block` edit is quoted inside the marked region.

### Task 6: the verdict separates the wave from the baseline
- Source: O-7, P4, C-2, D7
- Files: `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`, `skills/kb-index/references/audit.md`, `skills/kb-weave/scripts/lib/weave-report.mjs`, `skills/kb-weave/scripts/lib/weave-report.test.mjs`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`
- Do:
  1. `auditReport` skips excluded records and mirrors when it reads bodies for broken links — the rule `collectBrokenLinks` already applies — and adds `excludedDocuments` and `mirrorDocuments` beside `documents` and `canonicalDocuments`. No existing field is redefined (`weave-report.mjs` falls back to `documents − canonicalDocuments` for the mirror count).
  2. `verify` computes the wave's own broken edges (the ledger's accepted targets and the documents the wave wrote) and fails only on those; the corpus's pre-existing broken links become a named baseline finding with counts by class.
  3. `waveVerdict` keeps `unknown` for an unknown coverage verdict; a clean wave over a dirty corpus reads `pass` plus the baseline line.
- Interfaces: the baseline finding is what the second measured wave (Task 17) compares against.
- Risk: an audit that stops reading mirrors changes counts other reports quote — the new fields make the difference visible instead of silent.
- Revert: `git revert` both commits.
- Verify: a fixture with a pre-existing broken link and a clean wave → `verdict: pass` plus the baseline line; a wave that writes a broken edge → `fail`.
- Commit: `fix(kb-index): audit reads no excluded or mirror body` + `fix(kb-weave): the verdict separates the wave from the baseline`
- Done: 878dcb2, 4da01de, 6cddc99. The kb-index and kb-weave suites pass (218 tests); `compliance` reports no finding. `audit` opens no mirror and no excluded document and reports `mirrorDocuments` / `excludedDocuments` beside `documents`; `verify` fails only on a link inside the marked `## Related` region of a document the wave wrote and names every other broken link as the corpus's baseline.

### Task 7: measure the wave — network, precision, cost, candidate digest
- Source: O-15, O-29, P6.6, P10, D10
- Files: `skills/kb-weave/scripts/lib/weave-report.mjs`, `skills/kb-weave/scripts/lib/weave-report.test.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.test.mjs`, `skills/kb-weave/scripts/lib/weave-plan.mjs`, `skills/kb-weave/scripts/lib/weave-plan.test.mjs`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-weave/references/waves.md`
- Do:
  1. `network:` in `verify` — documents with at least one typed edge, edges by type, the reciprocal share of symmetric edges, strict orphans remaining, weak components, judged coverage (judged ÷ canonical).
  2. Rejection classes: a closed list (`not-the-object`, `index-page`, `same-vocabulary`, `already-linked`, `transitive`, `duplicate-direction`, `out-of-scope`, `other`) stored beside the reason; `verify` prints `precision@5: accepted/candidates` and the classes by count. A class outside the list is a finding, never a silent `other`.
  3. `cost:` — the plan's own byte size (the input the judge reads), the candidate count, the rejection count. No token estimate is invented.
  4. `candidateDigest`: the planner stores a digest of the sorted candidate paths on the entry; a document re-enters the working set when the digest changes although its hash did not, and `plan` says why (`hash-changed` or `candidates-changed`).
  5. The plan prints the digest state (`none | unverified | stale | fresh`) and, when stale, the facts still on the face — today everything but `fresh` collapses to `null` (O-29).
- Interfaces: precision@5 is P1's acceptance metric (the pilot's 22%, the target ≥40%).
- Risk: a metric that nobody reads is noise — the three lines stay in the report's Findings, one line each.
- Revert: `git revert` the commit.
- Verify: `node --test skills/kb-weave/scripts/lib/weave-report.test.mjs skills/kb-weave/scripts/lib/weave-plan.test.mjs skills/kb-weave/scripts/weave.mjs.test.mjs` → pass; a fixture where a new document links to a judged document → the judged document re-enters the plan with `candidates-changed`.
- Commit: `feat(kb-weave): measure the wave — network, precision@5, rejection classes, cost, candidate digest`
- Done: 9d9e25a, 8c926d6. The six weave suites pass (87 tests); `compliance` reports no finding. `verify` prints `network:`, `precision@5:` and `cost:`; a rejection may carry a class from the closed list and an unknown class is a finding; the entry stores a digest of its candidate set, so a judged document re-enters the plan with `candidates-changed`; the plan prints the digest state and the facts of a stale digest.

### Phase C — reading the web

### Task 8: the Related block is parsed into typed edges (Layer 1)
- Source: O-6, O-16, §5.2 Layer 1, D8
- Files: `skills/kb-weave/scripts/lib/weave-related.mjs`, `skills/kb-weave/scripts/lib/weave-related.test.mjs`, `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/lib/kb-build.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`, `skills/kb-index/references/graph.md`, `skills/kb-weave/references/decisions.md`, `docs/kb-index-design.md`, `roles/**`
- Do:
  1. The grammar (D8) in `renderRelatedBlock`: `<token>` is the target's id else its slug, never a title; the parser lives in kb-core (`parseWeaveRegion(body, fromPath, knownPaths)`) and is the single reader of the marked region.
  2. `buildRecord` stores `weaveEdges` (`{ target, type, reason, anchor }`); `INDEX_SHAPE_VERSION` → 10; `buildGraph` emits kind `weave` with `key` = type; `shortestPath` weighs it 1.
  3. `graph --json`, `related`, `path` and `backlinks` carry the kind and print the type; `related` prints the reason; `search` appends a short `relations:` suffix to a hit that has typed edges.
  4. A hand-written `## Related` outside the markers is never parsed as a weave edge; a document that names the markers without owning a region yields no edges.
  5. `build` writes `.kbindex/weave-edges.json` (`{ schema: 1, documents, edges }`) — the cheap marker the session-start hook reads (Task 14).
  6. `docs/kb-index-design.md` records the shape bump and the new artifact; its digest is refreshed in the same commit.
- Interfaces: the hub ranking by provenance (Task 13) and the HTML view (Task 15) read these edges.
- Risk: the record shape is a machine contract read by hooks at every Stop — the bump forces a full re-extract, which is the intended behaviour.
- Revert: `git revert` the commit; `INDEX_SHAPE_VERSION` returns to 9 and a `build` drops `weaveEdges`.
- Verify: `node --test skills/kb-index/scripts/lib/kb-core.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs skills/kb-weave/scripts/lib/weave-related.test.mjs` → pass; a fixture document with a marked block → `graph --json` shows the `weave` edge with its type; a fresh clone without `.kbindex/` answers typed edges after `build`.
- Commit: `feat(kb-index): the Related block is parsed into typed edges (shape 10)`
- Done: 5654563, e34c795, e2704b3. The kb-index and kb-weave suites pass (350 tests); `compliance` reports no finding and the design document's digest is fresh. `buildRecord` parses the marked region into `weaveEdges` (shape 10); `buildGraph` emits kind `weave` weighed like a relation; `graph`, `backlinks`, `related` (with the reason) and `search` (`relations:`) carry it; `build` writes `.kbindex/weave-edges.json` only when the index holds typed edges.

### Task 9: the web has queries — neighbors, explain, context, pending reciprocity
- Source: O-6, O-12, P3, D9, decision 7
- Files: `skills/kb-weave/scripts/lib/weave-query.mjs`, `skills/kb-weave/scripts/lib/weave-query.test.mjs`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.test.mjs`, `skills/kb-weave/SKILL.md`, `skills/kb-weave/references/waves.md`, `roles/**`
- Do:
  1. A new pure module `weave-query.mjs` over index records, ledger entries and the graph: `neighbors <path> [--type <t>]` (typed edges with reason, provenance and the evidence reference), `explain <a> <b>` (the cheapest chain with edge labels), `context <path|card-id>` (the neighbourhood of an entity across waves, as a tree). `--json` for every command; the text output stays short.
  2. Reciprocal write: a symmetric edge (`related`, `decisions`) accepted on one side is also written into the target's `## Related` region in the same `apply`. The write **merges** into the existing region — it may only add a line, never replace or drop one — is idempotent, goes only to a canonical non-excluded target, and obeys the Task 2 guards (a reason is required, no append into an open fence). The decision that wrote it records `reciprocal: [{ to, type, reason }]` on its own ledger entry and the target is **not** marked judged: a reciprocal write never removes a document from the working set. `verify` names every document written outside the batch. `parent`/`children` stay one-sided unless the judge writes both.
  3. `plan` prints inbound edges — links, resolved refs and ledger edges aimed at the document — beside the outgoing ones.
  4. SKILL.md gains a step before `plan`: consult the graph (`weave neighbors` / `kb.mjs related`) so a wave starts from what is already known.
- Interfaces: Task 15's renderer consumes this model; Task 10's export carries `pending` items.
- Risk: SKILL.md is 77 lines under its budget — the new step must stay short.
- Revert: `git revert` the commit; the module disappears with it.
- Verify: `node --test skills/kb-weave/scripts/lib/weave-query.test.mjs skills/kb-weave/scripts/weave.mjs.test.mjs` → pass; on the field wave's shape, `explain` returns signal → checklist → cutover with the reasons.
- Commit: `feat(kb-weave): the web has queries — neighbors, explain, context, reciprocal writes`
- Done: 52d8edb, fe63ae1. The weave suites pass (93 tests); `compliance` reports no finding. `weave-query.mjs` answers `neighbors`, `explain` and `context` over the committed blocks with the ledger's decisions over them; a symmetric edge is written to **both** sides in one `apply` — merging, never dropping a line, never into a mirror or an excluded document, and only when the source block was written; the source entry records `reciprocal: [{ to, type, reason }]` and the target is never marked judged; `plan` prints inbound links, refs and ledger edges.

### Task 10: the ledger is portable
- Source: O-14, §5.2 Layer 1 item 3, P6.5, decision 6
- Files: `skills/kb-weave/scripts/lib/weave-ledger.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.test.mjs`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-weave/references/decisions.md`, `docs/kb-index-design.md`, `roles/**`
- Do:
  1. `weave ledger export <file>` writes a deterministic committed JSON (schema 2, entries sorted, no timestamps) — the rejection memory and the reasons. The destination is always explicit; nothing is written by default.
  2. `weave ledger import <file>` merges it into the local ledger; an entry at a newer hash wins and nothing is deleted.
  3. `weave ledger sync` rebuilds the **accepted** edges from the marked `## Related` regions in the documents — the committed truth — so a fresh clone recovers the graph without any ledger; rejections survive only through the export.
  4. The design document records the export as the second exception to §12; its digest is refreshed.
- Interfaces: `sync` reads the grammar of Task 8; the export carries the fields of Tasks 1, 2, 7, 9 and 13.
- Risk: an export file is a committed artifact in someone else's repository — it is opt-in and never written by `verify` or `record`.
- Revert: `git revert` the commit.
- Verify: export → `kb.mjs clean` → import → the ledger is identical; `sync` on a clone without `.kbindex/` rebuilds the accepted edges from the blocks.
- Commit: `feat(kb-weave): the ledger is portable — export, import, and sync from the committed blocks`
- Done: 03b15e8, 2641132, 28647ed. The weave suites pass (94 tests); `compliance` reports no finding and the design document's digest is fresh. `ledger export <file>` writes the ledger verbatim to an explicit destination, `ledger import <file>` merges it back without deleting anything, and `ledger sync` rebuilds the accepted edges from the marked regions the build parsed — a fresh clone recovers the graph without a ledger, and the rejections survive only through the export.

### Phase D — better candidates

### Task 11: entities and structure feed the candidates
- Source: O-1, O-28, P1 (first half), C-4
- Files: `skills/kb-index/scripts/lib/kb-entities.mjs`, `skills/kb-index/scripts/lib/kb-entities.test.mjs`, `skills/kb-index/scripts/lib/kb-build.mjs`, `skills/kb-index/scripts/lib/kb-fs.mjs`, `skills/kb-index/scripts/lib/kb-suggest.mjs`, `skills/kb-index/scripts/lib/kb-suggest.test.mjs`, `skills/kb-weave/scripts/lib/weave-plan.mjs`, `skills/kb-weave/scripts/lib/weave-plan.test.mjs`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-weave/references/waves.md`, `docs/kb-index-design.md`, `roles/**`
- Do:
  1. A new pure module `kb-entities.mjs`: identifier extraction over the raw text (card ids, MR numbers, ADR and contract codes, service names) with the first section line of each occurrence; the map is `entity → [{ path, line }]` and carries no prose. `build` writes `.kbindex/entities.json` (schema 1) beside `sections.json`.
  2. `plan` offers "shares entity X" candidates beside the lexical ones, each with the entity and the two lines that prove it.
  3. Structural candidates handed in as data: package and directory siblings, inbound edges from `buildGraph(records, { canonical: true })`, frontmatter `parent` / `source` / import origin.
  4. The stem rule: the suggester gains the fallback the face search already has (a shared word of four characters or more matches by its stem) — on a Russian corpus inflection is the recall loss the first pass read as "lexical overlap is not a relation". The entity path is not affected by `dfMin`.
  5. Tests over a Russian fixture (inflected forms, `Ф1-RB-09`-shaped ids).
- Interfaces: the entity lines are what `evidence` (Task 13) cites.
- Risk: a new derived artifact — it holds paths and lines only, never text; an identifier that appears in a single document is kept, because the map is about what a document is about, not only about what it shares.
- Revert: `git revert` the commit; `build` stops writing the artifact.
- Verify: `node --test skills/kb-index/scripts/lib/kb-entities.test.mjs skills/kb-index/scripts/lib/kb-suggest.test.mjs skills/kb-weave/scripts/lib/weave-plan.test.mjs` → pass; on the field wave's inbox batch the checklist target appears in the top 5 through the entity rule.
- Commit: `feat(kb-index): entities and structure feed the candidates`
- Done: 46b5a4a, d52bdb6. The kb-index and kb-weave suites pass (419 tests); `compliance` reports no finding and the design document's digest is fresh. `kb-entities.mjs` extracts card ids, merge requests, decision and contract codes and the configured origin fields with the line each sits on; `build` writes `.kbindex/entities.json` (paths and lines only, a lone identifier kept); `plan` offers `entity` candidates beside the lexical ones and `structural` ones (siblings, inbound links and relations); the suggester gained the stem fallback of the face search.

### Task 12: candidates carry their face; anchors have a fallback; the list may be empty
- Source: O-2, O-29, P1 (second half), P5, P10
- Files: `skills/kb-weave/scripts/lib/weave-plan.mjs`, `skills/kb-weave/scripts/lib/weave-plan.test.mjs`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-weave/references/waves.md`, `roles/**`
- Do:
  1. Every candidate carries its face — title, gist line, anchor, docType and status when present — so a rejection costs no file read.
  2. Anchor fallback for body-only documents: the first heading, else the densest section, else a parsed leading `key: value` block (the inbox format `тип/карточка/кто/факт`) as pseudo-frontmatter, with `title` from the header instead of empty.
  3. Thresholds: boilerplate downweight (signal headers, generic verbs), a minimum of two shared rare terms or a floor score, and **zero candidates** as a legitimate answer; `plan --candidates <n>` (default 5) widens the list.
  4. `candidateDigest` (Task 7) is computed over the final list, so a threshold change re-opens the affected documents once, visibly.
- Interfaces: the acceptance metric of Task 7 is measured over this list.
- Risk: a threshold change re-opens judged documents — that is the point, and `plan` says why.
- Revert: `git revert` the commit.
- Verify: a short body-only document yields zero candidates instead of five at 0.1; a rejection needs no target read.
- Commit: `feat(kb-weave): candidates carry their face, anchors have a fallback, the list may be empty`
- Done: 8f6373b, c7867da. The kb-index and kb-weave suites pass (421 tests); `compliance` reports no finding. Every candidate carries the target's face; a body-only document gets its anchor and title from the first heading, else from a leading `key: value` block; a lexical candidate needs two non-boilerplate shared terms or a score above the floor, zero candidates is a legitimate answer, and `plan --candidates <n>` widens the list.

### Phase E — vocabulary and evidence

### Task 13: the vocabulary the corpus needs, with evidence and provenance
- Source: O-4, O-5, P2, decisions 1–4
- Files: `skills/kb-weave/scripts/lib/weave-ledger.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.test.mjs`, `skills/kb-weave/scripts/lib/weave-apply.mjs`, `skills/kb-weave/scripts/lib/weave-related.mjs`, `skills/kb-weave/scripts/lib/weave-related.test.mjs`, `skills/kb-weave/scripts/lib/weave-report.mjs`, `skills/kb-weave/scripts/lib/weave-report.test.mjs`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-weave/references/decisions.md`, `roles/**`
- Do:
  1. Extend the closed vocabulary: `implements`, `part_of`, `governs`, `amends`, `addresses`, `resolves`, `copy_of`, `imported_from`, and a scoped `supersedes` (no requirement that the old document call itself `superseded`; the reason names the scope). `EDGE_TYPES` and `references/decisions.md` follow; a type outside the list stays an `edge-type` finding.
  2. Section-anchored targets: `path#heading-anchor` is accepted, the rendered href carries the fragment, and `apply` refuses a fragment the target document does not have (`unknown-anchor`).
  3. `evidence` (`{ path, line }`, never a quote in the ledger) and `provenance` (`explicit | identifier | structural | semantic | protocol`) on every accepted edge; `verify` renders the reference and quotes the line from the file at report time. The block shows the reference as a nested `  - evidence: <path>:<line>` line — the parser reads only the `- <type>:` lines, so nothing of it reaches the index.
  4. Hubs by provenance: after Task 8, the hub ranking counts `explicit` + `identifier` edges only, so protocol edges no longer inflate a hub.
  5. The reason rule: one line, the document's language, and a per-type legend in `references/decisions.md` (`depends_on` → read before, `decisions` → rationale, `parent` → scope, `related` → lateral context, `supersedes` → the newer document wins, `addresses`/`resolves` → the signal is answered there).
- Interfaces: depends on Task 8 for the hub ranking; the ledger's `schema: 2` from Task 1 carries the new fields; the anchor check uses kb-core's heading parser.
- Risk: a wider vocabulary is a wider surface for a wrong type — the legend and the per-type examples in `references/decisions.md` are the mitigation, and `verify` prints the type distribution.
- Revert: `git revert` the commit; the vocabulary returns to the closed list of 2026-12-23.
- Verify: `node --test skills/kb-weave/scripts/lib/weave-ledger.test.mjs skills/kb-weave/scripts/lib/weave-related.test.mjs skills/kb-weave/scripts/weave.mjs.test.mjs` → pass; the field wave's partial-supersession and signal-addresses-phase cases get non-`related` types in a fixture; an edge without provenance or evidence is a finding.
- Commit: `feat(kb-weave): the vocabulary the corpus needs, with evidence and provenance`
- Done: 7700964, 5d20762. The weave suites pass (99 tests); `compliance` reports no finding. The closed vocabulary carries `implements`, `part_of`, `governs`, `amends`, `addresses`, `resolves`, `copy_of`, `imported_from` and a scoped `supersedes`; a target may name a heading and `apply` refuses a fragment the target does not have (`unknown-anchor`); every accepted edge may carry a `provenance` and an `evidence` reference — the ledger keeps the reference, the block carries it as a nested line, `verify` quotes the line from the file and names the edges without provenance or evidence; hubs count explicit and identifier edges only.

### Phase F — visibility and the human view

### Task 14: the graph is on the default read path, and the wave leaves a file
- Source: O-16, §5.2–§5.5, P9, decisions 8–9
- Files: `hooks/lib/plan-context-core.mjs`, `hooks/lib/plan-context-core.test.mjs`, `skills/kb-index/SKILL.md`, `skills/kb-weave/SKILL.md`, `skills/dispatch/SKILL.md`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-weave/scripts/lib/weave-report.mjs`, `roles/**`
- Do:
  1. `kbGraphBlock(projectDir)` in `plan-context-core.mjs`, modelled on `productBlock`: silent without `.kbindex/weave-ledger.json` **and** without `.kbindex/weave-edges.json`; two variants (ledger present / blocks only); the CLI path resolved from the module's own location; one or two lines; advisory, never a gate; silent in mode `off` with the other extras.
  2. `kb-index/SKILL.md` gains "relations first" — `kb.mjs related <path>` and the document's `## Related` block before answering how documents relate; `kb-weave/SKILL.md` and `references/waves.md` gain the "consult the graph before `plan`" step; `dispatch/SKILL.md` gains the one-liner.
  3. `verify --out <file>` writes the wave report as markdown to a path the caller names (the convention: `docs/reviews/<date>-<topic>-wave.md`), under an explicit flag; the report is otherwise unchanged.
  4. Hook tests: ledger + marker → the line names the ledger, the block and the CLI; blocks only → no ledger mention; neither → null; mode `off` → silent.
- Interfaces: the marker is written by Task 8; the report file is what Task 15's wave page sits next to.
- Risk: the block enters every session of every repository with the plugin — two lines, two `existsSync` calls, and silence when there is nothing woven.
- Revert: `git revert` the commit.
- Verify: `node --test hooks/lib/plan-context-core.test.mjs skills/kb-weave/scripts/weave.mjs.test.mjs` → pass; a fresh clone without `.kbindex/` and without a ledger stays silent.
- Commit: `feat(hooks): the documentation graph is on the session's default read path`
- Done: c939ced, b8d7c3b. The hook and weave suites pass (154 tests); `compliance` and `skill-size` report no finding. `kbGraphBlock` speaks when the ledger or the `weave-edges.json` marker exists, names the block and a CLI path resolved from the module's own location, and stays silent otherwise and in mode `off`; `kb-index/SKILL.md` and `dispatch/SKILL.md` carry the relations-first line; `verify --out <file>` writes the wave report to a named path.

### Task 15: the web has a human view
- Source: P7 (owner-ruled: committed), D9
- Files: `skills/kb-weave/scripts/lib/weave-graph.mjs`, `skills/kb-weave/scripts/lib/weave-graph.test.mjs`, `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-weave/SKILL.md`, `skills/kb-weave/references/waves.md`, `skills/kb-index/scripts/lib/kb-fs.mjs`, `skills/kb-index/scripts/lib/kb-fs.test.mjs`, `docs/kb-index-design.md`, `roles/**`
- Do:
  1. A pure renderer over the Task 9 model — no link inference of its own, so the picture cannot disagree with the commands.
  2. One self-contained static file, deterministic layout (no random seed), embedding a `<script type="application/json">` payload of the same graph; the agent reads the JSON, never the markup.
  3. Modes: `--ego <path> --depth N`, `--wave <n>` (the wave delta: new edges highlighted, rejections faded, reasons and provenance on hover), and the whole-corpus mode with collapsed clusters drilled down on click.
  4. Destinations: `weave graph --html --out <file>`; the corpus map's default is a configured committed path (a new `.kbindex.json` key `knowledgeGraph`, default `docs/KNOWLEDGE-MAP.html`), the wave page is written next to the wave report. The parity guard applies to the **corpus map only** — a re-render is byte-identical; the wave page is a one-time artifact stamped with the wave and the commit and is never re-rendered.
  5. The design document records the third exception to §12; its digest is refreshed.
- Interfaces: consumes Task 8's typed edges and Task 9's model; the wave mode consumes Task 5's `bodyEdits` and Task 7's measurements.
- Risk: the whole-corpus hairball — the default is the ego view and the corpus mode collapses to clusters; a stale committed page is guarded by the parity check on the map.
- Revert: `git revert` the commit; the committed pages leave with it.
- Verify: `node --test skills/kb-weave/scripts/lib/weave-graph.test.mjs skills/kb-weave/scripts/weave.mjs.test.mjs` → pass; `weave graph --html --ego <signal> --depth 2` opens offline and shows the neighbours with reasons and provenance; a second render is byte-identical; the wave page lists the batch's edges and rejections and appears in the wave commit's diff.
- Commit: `feat(kb-weave): the web has a human view — a deterministic, committed HTML render`
- Done: d586f39, d4eb3fd. The weave and kb-fs suites pass (139 tests); `compliance` and `skill-size` report no finding and the design document's digest is fresh. `weave-graph.mjs` renders one self-contained page over the Task 9 model — ego, wave delta or corpus clusters — with the model embedded as JSON and no timestamp or random seed, so a second render is byte-identical; `weave graph --html --out <file>` writes it, the corpus page defaults to the configured `knowledgeGraph` path, the wave page is stamped with its wave and the commit. The task's file list gained `kb-fs.mjs` and its test — the new config key must not read as an unknown one.

### Task 16: the repository can carry the rule in a managed block
- Source: §5.7, decision 10
- Files: `skills/bootstrap/SKILL.md`, `skills/bootstrap/references/harnesses.md`, `hooks/lib/managed-block.mjs`, `hooks/lib/managed-block.test.mjs`, `docs/skills.md`
- Do:
  1. The managed block (8–12 lines) is created or refreshed by the **bootstrap** skill **with the user's explicit consent**: an existing file is only appended to; an existing managed region (`<!-- specialist:start -->` … `<!-- specialist:end -->`) is the only text that may be replaced; a hand-written fragment covering the same rule is reported as an overlap and never duplicated; a symlink or generated `CLAUDE.md` is never overwritten.
  2. The block names commands and skills, never a hard-coded plugin path; `CLAUDE.md` gets a one-line pointer, never a second copy.
  3. A doctor or compliance check reports a stale managed block — report only, never a fix.
- Interfaces: the hook line (Task 14) stays the dynamic carrier; neither replaces the other.
- Risk: this writes into a repository's own files. The consent step is the task's core, and a decline leaves the hook line as the only carrier.
- Revert: `git revert` the commit; a block already written into a foreign repository stays there and is the owner's to remove.
- Verify: a fixture repository with an existing `AGENTS.md` → the block is appended and every existing byte is unchanged; a declined consent writes nothing; `node --test hooks/lib/plan-context-core.test.mjs` → pass.
- Commit: `feat(bootstrap): the repository can carry the graph rule in a managed block`
- Done: 373096d, 90bcf12. The hook suites pass (57 tests); `compliance` and `skill-size` report no finding. `hooks/lib/managed-block.mjs` appends the block to an existing file without touching a byte, replaces only the managed region, reports a hand-written rule as an overlap, refuses unbalanced markers and answers `blockState` (`absent | fresh | stale`) so a stale block is reported, never fixed; the bootstrap skill offers it only with the user's explicit consent and never overwrites a symlink or a generated `CLAUDE.md`. The task's file list gained the new module and its test.

### Task 17: full suite green, and the second measured wave
- Source: plan rule (multi-task plans end with the full-suite gate); the acceptance lines of the field report §3 and §6
- Do:
  1. Run the whole chain. This task **edits nothing and commits nothing**: a failure belongs to the task that introduced it and is fixed there, in that task's file list — a task without a `- Files:` line opens no scope, so a fix committed from here would be blocked by the gate.
  2. Read the result: `npm test` → no new failure against the branch tip; `node scripts/compliance.mjs` → no finding; `node scripts/skill-size.mjs` → no finding for kb-weave; `node skills/kb-index/scripts/kb.mjs health` → `verdict: pass`.
  3. Report the measurements a second wave on the same corpus (`C:\Users\bugae\dev\x5\documentation`, the same scope rule) produces: precision@5 against the pilot's 22% and the first wave's rate, the `network:` block before and after, how many documents re-entered the plan and why, the cost line, and the acceptance lines of §3 P1–P7 and §6 P8–P10 checked one by one.
- Risk: none; the task adds no change of its own.
- Verify: the acceptance lines above, each answered with a number from the second wave's report.

### Task 18: the review findings of the branch (2026-12-24)
- Source: the branch review of 2026-12-24 — its four blockers, fourteen should-fix defects and the documentation mismatches. This task opens the files the fixes touch; the fixes themselves are its "Do" list. The same review found five closed tasks whose commits touched files outside their `- Files:` line (Task 1 → `weave-plan.mjs` and its test, Task 4 → `weave-report.mjs`, Task 8 → `weave.mjs`, Task 9 → `weave-plan.mjs`, Task 11 → `kb.mjs`); the closed contracts stay as they are and the drift is recorded here.
- Files: `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-weave/scripts/lib/weave-apply.mjs`, `skills/kb-weave/scripts/lib/weave-apply.test.mjs`, `skills/kb-weave/scripts/lib/weave-related.mjs`, `skills/kb-weave/scripts/lib/weave-related.test.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.test.mjs`, `skills/kb-weave/scripts/lib/weave-graph.mjs`, `skills/kb-weave/scripts/lib/weave-graph.test.mjs`, `skills/kb-weave/scripts/lib/weave-plan.mjs`, `skills/kb-weave/scripts/lib/weave-plan.test.mjs`, `skills/kb-weave/scripts/lib/weave-query.mjs`, `skills/kb-weave/scripts/lib/weave-query.test.mjs`, `skills/kb-weave/scripts/lib/weave-report.mjs`, `skills/kb-weave/scripts/lib/weave-report.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`, `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/lib/kb-build.mjs`, `skills/kb-index/scripts/lib/kb-build.test.mjs`, `skills/kb-index/scripts/lib/kb-export.mjs`, `skills/kb-index/scripts/lib/kb-export.test.mjs`, `skills/kb-index/scripts/lib/kb-lint.mjs`, `skills/kb-index/scripts/lib/kb-lint.test.mjs`, `skills/kb-index/scripts/lib/kb-fs.mjs`, `skills/kb-index/scripts/lib/kb-fs.test.mjs`, `skills/kb-index/scripts/lib/kb-entities.mjs`, `skills/kb-index/scripts/lib/kb-entities.test.mjs`, `hooks/lib/managed-block.mjs`, `hooks/lib/managed-block.test.mjs`, `skills/kb-weave/SKILL.md`, `skills/kb-weave/references/waves.md`, `skills/kb-weave/references/decisions.md`, `skills/kb-index/SKILL.md`, `skills/kb-index/references/config.md`, `skills/kb-index/references/graph.md`, `docs/kb-index-design.md`, `README.md`, `docs/skills.md`, `docs/installation.md`, `roles/**`
- Do:
  1. The write gate refuses what it reports: an accepted edge with an empty or over-long reason or an unknown provenance is not written (`apply` skips the edge, `record` keeps refusing the entry).
  2. The reciprocal write adds a line to the target's existing region instead of re-rendering it — an evidence line or an anchored edge in that region survives, and a refused target never leaves the source written.
  3. `evidence.path` is validated: no CR/LF, no `..`, no absolute or drive path, and `verify` reads a line only from a canonical, non-excluded document of the index.
  4. An incremental `build` never empties the entity map: a reused record whose entities the artifact does not hold is re-read, and the auto-build writes `entities.json` as `build` does.
  5. The HTML view's edge list links the source to the source and the target to the target, both relative to the page's own directory.
  6. The `## Related` markers must be exactly one closed pair — anything else is `unbalanced-markers` and nothing is written.
  7. A document that starts with a thematic `---` and holds no fields has no frontmatter: the applier refuses it as `no-frontmatter`, like the corpus parser.
  8. An anchored edge survives the ledger: the anchor is stored, `record` canonicalizes the target, `ledger sync` keeps the anchor and drops an accepted edge the committed block no longer holds.
  9. A non-canonical spelling of a path (`./`, a backslash, a doubled slash) is a `not-canonical` finding in `apply`, never a write.
  10. `verify` names every document written outside the batch (the ledger's `reciprocal`), quotes its diff and checks its links as the wave's own.
  11. `weave graph --html` writes where the caller named: an absolute `--out` stays absolute, a configured `knowledgeGraph` that leaves the project is refused, the parent directory is created.
  12. The managed block compares line endings and counts its markers: a CRLF file is not "stale", and an unbalanced or duplicated pair is refused.
  13. Weave edges are typed edges in the hubs and in the knowledge map's edge line; the counters add up.
  14. `export --write` accepts a relative `--project`; `--kind weave` is a valid kind; `unresolvable-relation` fires for a token that names no document; `related` and `path` read the canonical graph; `suggest` counts canonical documents only and never re-proposes an edge the document already declares.
  15. The documents follow: the `@@T@@` placeholders become backticks, the design document names every writer outside `.kbindex/` (its digest is refreshed), `verify --out` is documented, the planner's working set is described as the weave ledger's, the shared-skills sentences count nine, `config.md` is the catalog it promises, the edge kinds and the lint rules are counted as the code has them, and the two plan contracts that name `reason` and `reciprocal: [{ from … }]` are corrected.
- Interfaces: no exported signature changes — every fix is additive or internal, so the sibling modules and the hooks keep working.
- Risk: the write path and the ledger shape; every refusal stays a finding, and a regression test per fix lands in the test file of the module it covers.
- Revert: `git revert` the commit; the mirrors, catalog and knowledge map are regenerated by `compliance --fix` and `kb.mjs export --write`.
- Verify: `node --test skills/kb-weave/scripts/weave.mjs.test.mjs skills/kb-weave/scripts/lib/weave-apply.test.mjs skills/kb-weave/scripts/lib/weave-related.test.mjs skills/kb-weave/scripts/lib/weave-ledger.test.mjs skills/kb-weave/scripts/lib/weave-graph.test.mjs skills/kb-weave/scripts/lib/weave-plan.test.mjs skills/kb-weave/scripts/lib/weave-query.test.mjs skills/kb-weave/scripts/lib/weave-report.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs skills/kb-index/scripts/lib/kb-core.test.mjs skills/kb-index/scripts/lib/kb-build.test.mjs skills/kb-index/scripts/lib/kb-export.test.mjs skills/kb-index/scripts/lib/kb-lint.test.mjs skills/kb-index/scripts/lib/kb-fs.test.mjs skills/kb-index/scripts/lib/kb-entities.test.mjs hooks/lib/managed-block.test.mjs` → pass; `node scripts/skill-size.mjs` → no finding; `node scripts/compliance.mjs` → no finding; `node skills/kb-index/scripts/kb.mjs health` → `verdict: pass`; `npm test` → no new failure against the branch tip.
- Commit: `fix(kb-weave): the review findings - the write gate refuses what it reports, the ledger keeps anchors, the map counts weave edges`
- Done: f47ca72. The suites of its Verify line pass at that commit; `compliance` and `skill-size` report no finding. Fourteen of its fifteen items were re-proven closed at `a65142e`; item 15's edge-kind count in `docs/guides/knowledge-indexes.md` was still open after `7c1b185` and is carried into Task 19.

### Task 19: the second review's findings (2026-12-25)

- Source: `docs/specs/2026-12-25-kb-weave-specialist-quality.md` — the branch review of 2026-12-25: three blockers, twenty worth-fixing defects, the documentation mismatches and the notes. This task opens the files the fixes touch; the fixes themselves are its "Do" list.
- Files: `skills/kb-weave/scripts/weave.mjs`, `skills/kb-weave/scripts/weave.mjs.test.mjs`, `skills/kb-weave/scripts/lib/weave-apply.mjs`, `skills/kb-weave/scripts/lib/weave-apply.test.mjs`, `skills/kb-weave/scripts/lib/weave-graph.mjs`, `skills/kb-weave/scripts/lib/weave-graph.test.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.mjs`, `skills/kb-weave/scripts/lib/weave-ledger.test.mjs`, `skills/kb-weave/scripts/lib/weave-plan.mjs`, `skills/kb-weave/scripts/lib/weave-plan.test.mjs`, `skills/kb-weave/scripts/lib/weave-query.mjs`, `skills/kb-weave/scripts/lib/weave-query.test.mjs`, `skills/kb-weave/scripts/lib/weave-related.mjs`, `skills/kb-weave/scripts/lib/weave-related.test.mjs`, `skills/kb-weave/scripts/lib/weave-report.mjs`, `skills/kb-weave/scripts/lib/weave-report.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`, `skills/kb-index/scripts/lib/kb-build.mjs`, `skills/kb-index/scripts/lib/kb-build.test.mjs`, `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/lib/kb-export.mjs`, `skills/kb-index/scripts/lib/kb-export.test.mjs`, `skills/kb-index/scripts/lib/kb-fs.mjs`, `skills/kb-index/scripts/lib/kb-fs.test.mjs`, `skills/kb-index/scripts/lib/kb-lint.mjs`, `skills/kb-index/scripts/lib/kb-lint.test.mjs`, `hooks/lib/agents-block-core.mjs`, `hooks/lib/agents-block-reminder.test.mjs`, `hooks/lib/kb-gate-core.mjs`, `hooks/lib/kb-gate-core.test.mjs`, `hooks/lib/kb-gate.mjs`, `hooks/lib/kb-gate-codex.mjs`, `package.json`, `plugin.json`, `.claude-plugin/plugin.json`, `.zcode-plugin/plugin.json`, `.minimax-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `CHANGELOG.md`, `hooks/lib/managed-block.mjs`, `hooks/lib/managed-block.test.mjs`, `extensions/kb-gate.ts`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `skills/kb-weave/SKILL.md`, `skills/kb-weave/references/decisions.md`, `skills/kb-weave/references/edits.md`, `skills/kb-weave/references/waves.md`, `skills/kb-index/SKILL.md`, `skills/kb-index/references/config.md`, `skills/kb-index/references/graph.md`, `docs/kb-index-design.md`, `docs/guides/knowledge-indexes.md`, `docs/skills.md`, `docs/installation.md`, `docs/hooks.md`, `README.md`, `hooks/README.md`, `docs/specs/**`, `roles/**`
- Do:
  1. The three blockers: `plan` forwards `--min-score` and `--siblings` (the usage names them); `parseWeaveRegion` stops reading the nested evidence line into `record.weaveEdges` (four contract fields; `ledger sync` reads the reference from the committed block); `managed-block.mjs` refuses a symlink and writes a one-line pointer for `CLAUDE.md` instead of a second copy — or the bootstrap promise is corrected to what the tool does.
  2. The write path: `record --from-apply` refuses a dry-run result; the anchor check is fence-aware; the link label neutralises `[` as well as `]`.
  3. The wave's own accounting: `verify`'s edge list carries the reciprocal edges, so `network:` stops printing `reciprocal 0 of N`; `record` derives `candidateDigest` and `planBytes` when the entry carries none.
  4. The planner: entity candidates respect the already-linked set, and the combined candidate list is deduped by path.
  5. kb-index: an incremental build reuses an entity-free document; `collectBrokenLinks` reads the configuration once; `readEntities` gets the cap, schema and warn-once verdict its module header promises; the knowledge map drops edges and hubs aimed at an excluded document and lists a broken link once per canonical document; a scoped `lint` runs `duplicate-id` over the corpus pool.
  6. The carriers: the SessionStart line names a plugin-anchored command and the owner's consent; the block names the skill that owns the code map; the overlap test matches the bootstrap promise; the pi/omp gate runs the link-pass verdict; `linkPassStaleness` reuses the staleness the adapter already computed; the roles gate reports every stale mirror, not the first.
  7. The documents: SKILL.md's path-token rule, the rendered-line grammar in `decisions.md` and `edits.md`, the guide's edge kinds and configuration table, `docs/skills.md`'s edge description, the README and installation hook lists and counts, and the seven report artifacts whose `## Related` region sits after their terminal `Recurring:` line.
  8. The derived artifacts follow in the same task: `node scripts/compliance.mjs --fix`, then `node skills/kb-index/scripts/kb.mjs export --write`.
- Interfaces: no exported signature changes — every fix is additive or internal; `record.weaveEdges` keeps exactly `{ target, type, reason, anchor }`.
- Risk: the write path, the ledger shape and the index shape; every refusal stays a finding, and a regression test per fix lands in the test file of the module it covers.
- Revert: `git revert` the commits; the mirrors, catalog and knowledge map are regenerated by `compliance --fix` and `kb.mjs export --write`.
- Verify: `node --test` over the weave, kb-index, hook and compliance suites → pass; `node scripts/skill-size.mjs` → no finding; `node scripts/compliance.mjs` → no finding; `node skills/kb-index/scripts/kb.mjs health` → `verdict: pass`; `npm test` → no new failure against the branch tip.
- Commit: `fix(kb-weave): the second review's findings - the plan flags reach the planner, the index keeps no evidence, the block refuses a symlink`
- Done: 1a35918, f58f060. The three blockers, the twenty worth-fixing findings and the notes are fixed, each with a regression test in the module's own test file; `compliance` (36 skills, 5 roles, docs parity, catalog), `skill-size`, `check-syntax` (283 files) and `check-extensions` report no finding, `kb.mjs health` returns `verdict: pass`, and the mirrors, the catalog and the knowledge map are rebuilt in the same task.

### Task 20: the performance layer's own gate gaps (2026-12-25)

- Source: the commit `6b06f36` (the performance layer, committed as it stood in the working tree) leaves the repository's gates red: `check-extensions` counts twelve TypeScript surfaces where the tree has thirteen, `docs/hooks.md` carries no `## performance-monitor` section, `extensions/README.md` lists no `performance-monitor.ts`, and `hooks/lib/performance-optimizer.test.mjs` calls `require` in an ESM test.
- Files: `scripts/check-extensions.test.mjs`, `hooks/lib/performance-optimizer.test.mjs`, `extensions/README.md`, `docs/hooks.md`, `scripts/lib/config-manager.mjs`, `examples/performance-integration-examples.mjs`
- Do:
  1. `check-extensions.test.mjs` counts the surfaces the tree has (thirteen).
  2. `docs/hooks.md` gains the `## performance-monitor` section the gate demands, and `extensions/README.md` names `performance-monitor.ts`.
  3. The ESM test imports `node:fs` instead of calling `require`. The pool-reuse expectation of `ConnectionPool manages connections` is the performance layer's own design question and stays with its author.
  4. The two syntax errors the tree carries once the performance files are tracked (`scripts/lib/config-manager.mjs` — a missing colon; `examples/performance-integration-examples.mjs` — an export block duplicating declarations that already export themselves) are fixed.
- Risk: none beyond the wording of two documents.
- Revert: `git revert` the commit.
- Verify: `node --test scripts/check-extensions.test.mjs` → pass; `node scripts/compliance.mjs` → no finding; `node --test hooks/lib/performance-optimizer.test.mjs` → the `require` failure is gone.
- Commit: `chore(perf): the performance layer's own gate gaps - the surface count, the document mentions, the ESM import and the two syntax errors`
- Done: 3f7d1f7. `check-extensions` counts the thirteen TypeScript surfaces, `docs/hooks.md` and `extensions/README.md` name the performance monitor, the ESM test imports `node:fs`, and the two files that became tracked with the performance commit parse again. The pool-reuse expectation of `ConnectionPool manages connections` stayed open and is carried into Task 21.

### Task 21: the performance layer's CI failures (2026-12-25)

- Source: the CI run on `375c17b` (PR #74) — `hooks/lib/performance-optimizer.test.mjs` fails on every job: `ConnectionPool manages connections` expects the first released connection back while the pool hands back the most recent one (LIFO), and `measureAsync tracks performance` asserts a ≥10 ms average for a 10 ms timer, which Node 18's timers do not guarantee.
- Files: `hooks/lib/performance-optimizer.test.mjs`, `hooks/lib/performance-optimizer.mjs`
- Do:
  1. The pool's reuse order is documented where it is implemented (LIFO) and the test asserts it: a released connection is reused and nothing new is created.
  2. The timing assertion becomes a bound the runtime guarantees (a 10 ms timer may fire a millisecond early on Node 18), still proving the measurement captured the wait.
- Risk: none — two test expectations and one comment; no runtime behaviour changes.
- Revert: `git revert` the commit.
- Verify: `node --test hooks/lib/performance-optimizer.test.mjs` → pass; the three CI jobs (Node 18, current, Windows) green.
- Commit: `fix(perf): the two failing performance-layer tests - the pool's reuse order and the Node 18 timer bound`
- Done: 16ed8a8
. `node --test hooks/lib/performance-optimizer.test.mjs` passes (13 tests); the pool's LIFO reuse is asserted and documented where the pool is implemented, and the `measureAsync` bound is one the Node 18 timers guarantee. The full run leaves only the two `copy-skills` tests this environment fails (`node` is not on the shell script's PATH).

## Revert

Undos in reverse execution order, then one post-rollback verify:

- Task 20: `git revert` the commit.
- Task 19: `git revert` the commits; the mirrors, catalog and knowledge map are regenerated by `compliance --fix` and `kb.mjs export --write`.
- Task 18: `git revert` the commit; the mirrors, catalog and knowledge map are regenerated by `compliance --fix` and `kb.mjs export --write`.
- Task 16, 15, 14: `git revert` each commit; the committed wave page and a managed block already written into a foreign repository are ordinary files and stay the owner's.
- Task 13, 12, 11: `git revert` each commit — the entity artifact disappears with its build, the vocabulary returns to the closed list of 2026-12-23.
- Task 10, 9, 8: `git revert` each commit; `INDEX_SHAPE_VERSION` returns to 9 and a `build` drops `weaveEdges`; a v2 ledger on a reverted plugin reads as corrupt and is rebuilt.
- Task 7, 6, 5, 4, 3, 2, 1: `git revert` each commit in that order.
- After rollback: `node skills/kb-index/scripts/kb.mjs build && node skills/kb-weave/scripts/weave.mjs decisions && npm test` → the index rebuilds on the old shape, the ledger reads, the chain is green.
