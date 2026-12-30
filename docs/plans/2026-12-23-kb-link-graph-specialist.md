---
id: kb-link-graph-specialist
children: []
status: approved
last-updated: 2026-12-30
---

# kb-index: the visible link graph — mentions, mirrors, suggestions, an exported map (implementation plan, specialist)

- Date: 2026-12-23
- Status: **approved** by the owner on 2026-12-23, after the review of the same day — all 16 tasks are closed (`- Done:` lines) and merged in #74. The measurements below are the record of why this work exists; they are reproducible with the commands in "Source of record".
- Specs: none — no spec chain exists for this feature; the Design section of this file is the source of record. A conscious deviation from the `implementation-plan` precondition (a repo spec), by the owner's request of 2026-12-23 — the same shape as the 2026-12-07 and 2026-12-22 plans.
- Repository: specialist
- Branch: `feat/kb-link-graph` — from `main`, created before Task 1; one branch for the whole plan; spec-review diffs it against the base.
- Execution: one task = one commit, in order; each task is executable by a fresh agent holding this plan alone.
- Ambiguity: on an ambiguity the Design section does not cover — halt and ask. Silence is not an option.
- Blast-radius class: small-to-standard — one repository, local interfaces, every contract additive. `index.json` is read by hooks at every Stop, so record-shape changes are the risk this plan is written around.
- Owner rulings of 2026-12-23: (1) the tool **proposes** links and never edits an existing document — the single exception is the generated map file of Task 6, written only under an explicit flag; (2) the priority order is visible links first, then the exported map, then frontmatter discipline, then corpus trust; (3) completeness is enforced at three levels — the `coverage` report, a Stop-gate half on base branches, and CI with docs parity for the committed map; (4) a document counts as processed when it has a link pass **at its current hash** — accepting a proposal stays a human decision and never fails a verdict.
- Review rulings of the same day: (5) **a mention never satisfies `linked`** — only a markdown link or a resolved relation does, and every report that counts connectivity prints the kind it counted (the reason: the largest mention sources in this corpus are the plans' own `- Files:` lists, which would otherwise close the graph without a human decision); (6) the satellite plan `docs/plans/2026-12-23-kb-weave-specialist.md` runs a **manual pilot before any of its code is built**; (7) the D3 prose id leaves the graph — it is a lint finding, not a record field.

## Source of record

The owner's question of 2026-12-23: how to get one knowledge space out of scattered documents —
links between existing documents, and a way to run it on demand over a large corpus. The
measurements that answer it, taken on this repository at `643de9c`:

| Measurement | Value | Command |
|---|---|---|
| Documents indexed | 660 | `kb.mjs status` |
| Orphans (nothing points at them) | 533 (81%); 193 excluding the `roles/**` mirrors | `kb.mjs audit` |
| Documents with markdown links / with resolved frontmatter relations | 53 / 7 | `.kbindex/index.json` |
| **Implicit edges** — `.md` paths in backticks | **467 edges in 93 documents** (mirrors excluded) | one-off scan over the corpus |
| Orphans if implicit edges counted | **193 → 73 (−62%)** | same scan |
| Unique content hashes | 273 of 660 — 574 documents sit in 187 duplicate groups (the `roles/**` mirrors of `skills/**`) | hashes in `index.json` |
| Broken links / dependency cycles / changed after `last-updated` / no anchor / no gist | 8 / 5 / 11 / 58 / 2 | `kb.mjs audit` |
| Timing on 660 documents | `build` 0.27 s · `audit` 0.35 s · `search` 0.22 s | `time node …/kb.mjs <command>` |
| TF-IDF cosine over `sections.json`, 268 non-mirror documents | 14 ms brute force; top-5 for `docs/kb-index-design.md` = `skills/kb-index/SKILL.md`, `docs/guides/knowledge-indexes.md`, `docs/plans/2026-12-08-docs-sanity-specialist.md`, `docs/plans/2026-12-07-knowledge-control-specialist.md`, `docs/plans/2026-12-13-kb-base-branch-scope.md` | prototype over `.kbindex/sections.json` |

**Re-measured during the review** (same commit, plus the files added since — the two draft plans
and `docs/chains/2026-12-23-omp-tracker-agent-profiles/`): 662 records, 275 unique content hashes,
**270 non-mirror documents**, **490 non-mirror mention edges from 94 documents**, orphans
195 → 73, 53 documents with markdown links, 7 with resolved relations, 387 of 392 `roles/**`
records hash-identical to their `skills/**` source (the other 5 are `roles/<role>/README.md`,
which have no source). The Verify steps below quote these numbers; a further drift is a finding
to explain, not a silent pass.

**Re-measured again after the review amendments** (the amendments themselves added backticked
paths to both plans): 493 non-mirror mention edges from 95 documents, orphans **195 → 72**. Task 1's
Verify quotes 72 for that reason; the shipped extractor resolves an upward path (`../docs/hooks.md`)
exactly as `linkTargets` does, which the review's one-off scan did not.

Three mechanical gaps behind those numbers:

1. **Implicit edges are invisible.** Plans, specs, `CHANGELOG.md` and `README.md` reference each
   other with paths in backticks, not markdown links; `extractLinks` only reads markdown links.
2. **Some relation fields are never read.** `RELATION_FIELDS` is
   `parent, depends_on, children, br, us, supersedes`. The corpus also carries `related:`
   (9 documents, 3 of them with real edges — the `2026-12-21-hardening-audit-findings` chain)
   and `decisions:` (7 documents). The shipped spec templates
   (`skills/system-thinking/references/spec-format.md`, `skills/decompositor/references/spec-format.md`,
   `skills/brainstorm/references/spec-format.md`) teach `depends-on:` with a hyphen while the
   resolver reads `depends_on` — every future document written from those templates loses its edges.
   Frontmatter keys are taken verbatim (`parseFrontmatter`, no normalization).
3. **An id can live in prose.** `docs/reviews/2026-12-11-plugin-review.md` declares
   `- id: \`2026-12-11-plugin-review\`` in the body (line 3, **after** the document's first
   heading), so its record carries `id: ""`. This does **not** block the chain's
   `related: [2026-12-11-plugin-review]`: `resolveRefs` matches a token against ids **and**
   slugs (`slugOf` is the file's basename), and that slug is unique in the corpus — the edge
   resolves as soon as gap 2 is closed. The prose id is therefore a **lint finding** ("id only
   in prose"), not a graph feature: no `proseId` record field is added.

Corpus trust, measured the same day: `docs/plans/2026-12-07-knowledge-control-specialist.md`
(13 tasks, 0 `- Done:` lines) and `docs/plans/2026-12-13-kb-base-branch-scope.md` (6 tasks,
0 `- Done:` lines, 42 checked boxes, shipped as 0.64.0) are implemented but formally open, which
is part of why `plan-context` reports 53 open tasks.

## Constraints

Only what shapes the code. Sources: `CODESTYLE.md`, `docs/kb-index-design.md`, the gates.

- Zero npm dependencies, ESM, imports with the `node:` prefix (CODESTYLE §4).
- **Node 18 is the floor** — `.github/workflows/ci.yml` runs `npm test` on `ci-gate-node-18`
  ("docs/installation.md promises Node 18 as the minimum"). No `toSorted`, `Object.groupBy`,
  `import.meta.dirname`, RegExp `v` flag or any other Node 20+ API in the new modules; a Verify
  command that uses `--test-name-pattern` must be checked against Node 18 before it is trusted.
- **The configuration is a whitelist.** `readConfig` (`kb-fs.mjs`) reads a fixed field list and
  ignores everything else, so `derived`, `linkPass` and the map path do nothing until they are
  added there — and a misspelled key disables a feature silently. Every task that adds a key also
  adds the unknown-key warning (one stderr line naming the key) and a test that a malformed value
  reads as the safe default.
- **The config fingerprint gates record reuse.** `buildIndex` reuses records when
  `computeHash(JSON.stringify({ ...config, shape: INDEX_SHAPE_VERSION }))` matches. A config field
  that changes record content **must** be part of `readConfig`'s output, or an incremental build
  reuses records built under the old value.
- `kb-core.mjs` stays pure — no I/O (CODESTYLE §2). New pure logic goes into **new** lib files
  beside it; `kb-core.mjs` is already over the advisory per-file budget, so this plan grows it
  only by wiring lines.
- I/O lives in `kb-fs.mjs` and the new lib files; hooks import from
  `skills/kb-index/scripts/lib/`, never the reverse.
- `index.json` is a machine contract read by hooks at every Stop: fields are **added**, none is
  renamed, `"schema": 1` stays. A record-shape change bumps `INDEX_SHAPE_VERSION`
  (currently 5) or an incremental build reuses records of the old shape.
- **No body text in derived stores.** Every new field carries paths, ids, kinds and counts —
  never document prose. `sections.json` keeps its current contract (heading, line, term map).
- The CLI writes inside `.kbindex/` only — never a document (`docs/kb-index-design.md` §12). The
  one exception this plan introduces is Task 6's generated map, under an explicit `--write` flag.
- Exit codes: 0 success, 2 usage, 1 runtime (CODESTYLE §5). A finding is in the output or the
  JSON, never in the exit code. Nothing in this plan blocks: every command is on demand.
- Output goes through `out()` / `note()` (Buffer UTF-8), never `console.log`.
- Tests: `node --test` with `node:assert/strict`, no mocks; adapters spawn the real script over a
  temp repository made with `mkdtempSync` and cleaned on exit (CODESTYLE §6). A regression of new
  behavior is captured by a test in the same commit; new tests go into the existing test files of
  the module they cover. A name filter is `--test-name-pattern <re>` (`node --test -k` does not
  exist); the Verify commands below use it, and the `ci-gate-node-18` job is the place that
  proves the flag and the new modules hold on the promised Node floor.
- Skill budgets: `skills/kb-index/SKILL.md` ≤ 220 lines / 13 KB (188 lines today) — detail goes
  into `references/`, not into SKILL.md. A description stays under 300 characters
  (`MAX_DESCRIPTION` in `scripts/compliance.mjs`) and carries no colon-space.
- Docs parity is part of the gate (`scripts/compliance.mjs` F-16): a new skill needs README and
  `docs/skills.md` entries. This plan adds commands to an existing skill, so its doc duty is
  Task 14's file list — which must also carry `docs/skill-index.md`, because a changed SKILL.md
  frontmatter makes that generated catalog stale (`compliance.mjs` compares it in-process).
- `docs/*-design.md` is a `digestRequired` namespace: editing `docs/kb-index-design.md` makes its
  digest stale — Task 14 owns the refresh (`kb.mjs digest docs/kb-index-design.md` prints the stamp).
- `roles/**` are derived mirrors of `skills/**`, regenerated by `node scripts/compliance.mjs --fix`
  **after** the source commits (the WIP guard refuses `--fix` over a dirty `skills/` tree) — one
  catch-up, in Task 14.
- Test chain `npm test` = `scripts/test.mjs` + `check-syntax` + `check-extensions` + `skill-size` +
  `compliance` — green at every task tip.
- `.spec-gate`: this plan is `approved`, so its open tasks define the editable scope; a task closes with an explicit `- Done: <commit>` line.
- Commits: `type(scope): message` (CODESTYLE §8). Documents are English.
- The link-pass ledger lives in `.kbindex/link-pass.json` — derived, erasable, inside the self-ignoring store, carrying paths, hashes and proposal targets only. `clean` removes it with the store; nothing else in the project ever sees it.
- The gate's new half follows the existing fail-safe doctrine: no ledger, a broken ledger, a missing config, any internal error → silence; `stop_hook_active` still skips; a block names the exact command that resolves it.
- CI asserts that the gates leave the working tree untouched (`.github/workflows/ci.yml`): everything the new CI step writes goes into the self-ignoring `.kbindex/`, and `compliance.mjs` renders in-process and compares — it never writes.

## Design — the contract this plan builds

D1. **Two link kinds, not one.** `links` stays markdown links. A new record field `mentions`
    holds the `.md` paths a document names in backticks (outside fenced code), resolved against
    the corpus relative to the document's directory and then to the project root, self-references
    dropped. A mention is a weaker statement than a link — an example path is not a relation — so
    it is its own kind in the graph and in every report, and no report silently merges the two.
    A mention names whatever path the author wrote, **including a mirror**; the canonical view
    remaps it (D4), the raw record keeps it.

D2. **Every relation field the corpus actually uses is read.** `related` and `decisions` join
    `RELATION_FIELDS`. `depends-on` is read as an alias of `depends_on`: the raw field stays on
    the record (nothing is lost) and the resolved ref carries the **canonical key `depends_on`**,
    because `statusChainFindings` and `classifyCycle` match `entry.key === "depends_on"` — an
    alias that emitted its own key would silently drop those documents out of the status-chain
    and cycle checks. The audit names a hyphenated relation field as a spelling finding.
    Relation resolution order is unchanged (frontmatter `id`, then slug; ambiguity is never
    guessed). Two deliberate exclusions, because the new fields are symmetric by nature and
    would otherwise change existing verdicts with nobody asking: **`related` and `decisions` edges
    never enter `dependencyCycles` and never raise a status-chain finding** — a mutual `related:`
    pair is not a cycle, and an in-force document pointing at a draft through `related:` is not a
    broken chain. A relation-field **candidate** the resolver does not read is reported by the
    rule: a frontmatter key whose value is a string or a list holding a token that matches an
    existing id or slug. It is printed as a candidate, never as a defect.

D3. **An id in prose is a finding, not a field.** A document whose frontmatter carries no `id`
    while its body opens with a `- id: \`x\`` bullet (the corpus's one case sits **after** the
    first heading, so the scan is the leading bullet block of the body, not "lines before the
    first heading") is reported by `lint` (Task 7). The record keeps `id: ""`, nothing is
    invented, no record field is added, and no shape bump comes from this rule. `resolveRefs`
    needs no change: it already matches a token against ids **and** slugs.

D4. **Mirrors are named, not deleted.** A pure pass groups records by content hash. A config field
    `derived` (glob list, empty by default) marks derived trees; inside a group the canonical
    record is the one that matches no `derived` glob, and every other member gains
    `mirrorOf: <canonical path>`. A group with no canonical member, or several, yields no
    `mirrorOf` and one audit finding. Search, suggestions, hub counts and the exported map count
    **canonical documents only**; mirrors stay searchable by path and are labeled. In the
    canonical view an edge whose endpoint is a mirror is **remapped to its canonical document** —
    otherwise a mention of `roles/dev/skills/kb-index/SKILL.md` would give the mirror the
    in-degree and take it from the source.

D5. **Suggestions are lexical, deterministic and read-only.** A pure module computes TF-IDF over
    the document-level term maps of `sections.json` (df over canonical documents), cosine
    similarity, top-k neighbours. No embeddings, no network, no model, no write. Each suggestion
    carries the shared terms that produced it — a suggestion without a reason is not reviewable.
    Scale: an inverted index with a df cut-off keeps the pass linear in postings; the corpus
    measurement in "Source of record" is the floor, not the ceiling. `suggest --all` prints the
    proposals for every canonical document and still writes nothing — the recording command is
    `pass` (D10).

D6. **The graph is data.** `kb.mjs graph --json` returns typed edges (`link`, `mention`, `ref`
    with its key) over canonical documents; `kb.mjs backlinks <doc>` answers "who points at this"
    in one command. Both are derived from the index — nothing is written back into documents.

D7. **The knowledge map is a file, not a store.** `.kbindex/` ignores itself, so the link
    knowledge never reaches git. `kb.mjs export` prints the map; `kb.mjs export --write` writes
    `docs/KNOWLEDGE-MAP.md` — the tree of canonical documents per directory, hubs with their
    backlinks, orphans, broken edges, mirror groups — under a "generated by `kb.mjs export`, do
    not edit" header. It is a derived artifact exactly like `docs/skill-index.md`. The generated
    file is excluded from body indexing through `.kbindex.json`, so the map never indexes itself.
    Two rules make the committed file checkable (Task 13): the header carries **no volatile data**
    — no timestamp, no git SHA, no build time; "the index state" is reduced to deterministic
    facts (record count, `INDEX_SHAPE_VERSION`) — and `export` renders from the **same fresh
    in-memory build** compliance renders from, never from a possibly stale `index.json`. The map
    path also joins `conventions`, because an excluded document keeps a stub record that `audit`
    still counts in `documents`, `orphans`, `withoutGist` and `withoutAnchor`, and still reads
    from disk for `brokenLinks` — without the convention glob the map would read as a permanent
    noise orphan.

D8. **Discipline for new documents is a report, not a gate.** `kb.mjs lint` checks the frontmatter
    contract — id present and unique, status from the corpus vocabulary, non-empty gist, relation
    fields spelled with underscores and resolvable, id not only in prose, no dead markdown link —
    and prints findings. It never edits and never blocks; a project may run it in CI by reading
    the output, which is the project's own choice.

D9. **Corpus trust is mechanical.** The audit gains two candidate classes, both report-only:
    a document that declares `- Files:` lines and carries no `- Done:` line, with the count of its
    cited paths whose git change date is later than the document's `last-updated` (a plan-closure
    candidate); and the existing `drifted` set, now printed with the git date that would be the
    correct `last-updated` stamp. The tool prints stamps; a human or an agent pastes them.

D10. **A pass is a record, not a state of mind.** `kb.mjs pass` runs the suggestion engine over
     every canonical document and writes `.kbindex/link-pass.json`: per document its `hash` at
     pass time and the proposed targets — nothing else, no prose and no scores (the reasons stay
     in `suggest`'s output). The file is deterministic — entries sorted by path, proposals sorted,
     no timestamps — so a second `pass` over an unchanged corpus rewrites it byte-identically.
     `kb.mjs coverage` derives the state at read time and never trusts a stored verdict:

     | state | meaning |
     |---|---|
     | `unprocessed` | no ledger entry |
     | `stale` | the record's hash differs from the ledger's |
     | `pending` | proposals exist and none became a typed edge |
     | `linked` | at least one **typed** edge (markdown link or resolved relation) exists |
     | `mentioned` | only mention edges exist — reported, never counted as `linked`, never failing the verdict |
     | `no-suggestions` | the pass proposed nothing above the threshold |

     Acceptance is derived, never recorded: a proposed target that appears as a typed edge after
     the next `build` is accepted. `verdict: pass` means no canonical document is `unprocessed` or
     `stale` — `pending` and `mentioned` never fail it, because accepting a proposal is a human
     decision and a mention is not one. The pass is incremental: only `unprocessed` and `stale`
     documents are recomputed.

     **A stale index never yields a verdict.** `audit` rebuilds in memory; `coverage` reads the
     store, so a document edited after the last `build` would compare equal to the ledger and read
     as processed. `coverage` therefore runs the same mtime+size divergence probe `status` runs
     and, when the index diverges from disk, prints the stamp `search` prints and answers
     `verdict: unknown` — never `pass`. (Reading live hashes is the alternative; the refusal is
     the smaller change and keeps `coverage` read-only.)

D11. **Enforcement splits by where the ledger exists.** The ledger is derived and never
     committed, so a fresh clone has none — and that decides what each level can verify:

     - **Report.** `coverage` prints the verdict; nothing enforces it.
     - **Stop gate, base branches only.** The kb-gate verdict gains a third half beside the stale
       index and the digests: canonical documents that are `unprocessed` or `stale`. It enforces
       only when `.kbindex.json` sets `linkPass: "enforce"` (default `"report"` — a project opts
       in deliberately) and `gateScope` says the branch is a base branch. The block names one
       command: `kb.mjs pass`. A `verdict: unknown` (stale index, D10) is silence, like every
       other fail-safe case — the stale-index half already asks for a `build`.
     - **CI.** A fresh clone verifies what does not need the ledger: the committed map is current
       (docs parity, D7), the pass runs to completion, `coverage` reports `pass` after it (a
       malfunction check, not a coverage check), and `audit --json` carries no broken edge and no
       mirror group without a canonical. Orphans, `pending` and closure candidates are printed,
       never failed — they need a decision.
     - **Docs parity.** `compliance.mjs` renders the map in-process from the corpus and compares
       it with the committed `docs/KNOWLEDGE-MAP.md`, exactly as it compares `docs/skill-index.md`.

## Decisions taken by default

Each one is a recommendation the approval may overturn; a change is an edit to this plan before Task 1.

1. **Mentions are a separate edge kind** rather than merged into `links`. Merging would give the
   −62% orphan drop immediately and blur a real distinction; keeping them apart costs one flag in
   the reports and keeps the audit honest. Per review ruling (5) they also never satisfy `linked`
   (D10), and connectivity is printed by kind: strict orphans (no link, no relation) and weak
   orphans (mentions only).
2. **`derived` is configuration, not a hard-coded `roles/**`.** The plugin is portable and knows
   nothing about this repository; this repository sets `derived: ["roles/**"]` in `.kbindex.json`.
3. **The exported map is the only file the tool writes outside `.kbindex/`**, only with `--write`,
   and only into the path the config names (default `docs/KNOWLEDGE-MAP.md`). Everything else
   stays propose-only, per the owner's ruling.
4. **`suggest` never writes and never ranks a mirror.** A mirror suggestion is noise by
   construction, and D4 makes it impossible by construction.
5. **No new skill.** Everything lands in `kb-index`; `docs-audit`'s sanity sweep reads the new
   audit fields through `--json` exactly as it reads the existing ones.
6. **The similarity floor is not configurable in this plan.** Thresholds and a df cut-off are
   constants in the module; tuning them is a follow-up once a second corpus has been measured.
7. **The ledger is derived and never committed.** A committed ledger would let CI verify coverage
   on a fresh clone, at the price of a versioned artifact that drifts and a `--check` mode; the
   default keeps the store erasable, puts coverage enforcement in the session (gate) and map
   freshness in CI (parity). The alternative stays open as a follow-up.
8. **`linkPass` defaults to `"report"`.** A gate that blocks the first session of a project that
   never ran a pass is an onboarding wall; opting in is one config line.
9. **Coverage counts canonical documents only.** A mirror carries `mirrorOf` and is never
   `unprocessed`; an `exclude`d document is outside the contract — it has no body, no terms and no
   proposals.
10. **CI fails on mechanical defects and reports judgment items.** Broken edges, ambiguous mirror
    groups, a stale committed map and a malfunctioning pass fail; orphans, pending proposals and
    plan-closure candidates are printed.
11. **`related` and `decisions` stay out of the cycle and status-chain checks** (D2). They are
    symmetric by nature; reading them as hierarchy would add cycles and chain findings nobody
    asked for. The exclusion is a tested behaviour, not an omission.
12. **An edge whose endpoint is a mirror is remapped to its canonical document** in the canonical
    view (D4) — otherwise mirrors collect the in-degree that belongs to their source.
13. **Parity stays inside `compliance`, and therefore inside `npm test`.** The price is real: every
    corpus change — a document added, renamed or removed anywhere in the repository, including
    work done under the other open plans — makes the suite red until `kb.mjs export --write` runs.
    A CI-only step (`scripts/knowledge-map-check.mjs`) is the alternative; it stays a follow-up.
14. **`coverage` refuses a verdict on a stale index** (`verdict: unknown`, D10) instead of reading
    live hashes — the smaller change, and it keeps the command read-only.
15. **The generated map's path joins `conventions`**, and an excluded stub keeps today's behaviour
    in the audit's count classes (D7): the plan does not change how `audit` counts excluded
    records, it only stops the map from reading as noise.
16. **An unknown `.kbindex.json` key warns** (one stderr line naming it) instead of being ignored
    silently; a malformed value reads as the safe default.

## Review focus

Failure modes this plan implies and no task tests:

- Mention noise: a backticked path used as an example (a template, a hypothetical file) becomes
  an edge. Mitigation is the separate kind plus `--kind` filters; a corpus with heavy template
  material may want `conventions` globs to exempt it — not built here. **The dominant case in
  this corpus is not an example path but a scope list**: 490 non-mirror mention edges come from 94
  documents, and the largest single source is a plan emitting 86 of them from its own `- Files:`
  lines. That is why a mention never satisfies `linked` (ruling 5) and why hubs and orphans are
  printed by kind — otherwise "the document most pointed at" means "the file most often listed in
  a plan's scope line".
- **Index growth against the read cap.** `index.json` is ~500 KB for 662 records and `readIndex`
  discards an artifact over `MAX_INDEX_BYTES` (64 MB); hooks read it at every Stop. Mentions grow
  it fastest on a corpus whose plans enumerate files. A separate derived store for mention edges
  (read only by `graph`, `backlinks` and `export`) is the follow-up if a large corpus approaches
  the cap — not built here.
- **Parity blast radius** (Decision 13): the committed map makes `npm test` depend on the whole
  corpus, so an unrelated documentation change in another plan's branch turns the suite red until
  the map is regenerated. Read the parity finding as "run `export --write`", never as a defect in
  the change that happened to add a file.
- Mirror canonicalization on a corpus where the derived tree is *ahead* of the source (a stale
  mirror): the canonical pick follows the `derived` globs, not freshness. A stale mirror then
  hides its source. The audit's mirror-group finding should be read with that in mind.
- `INDEX_SHAPE_VERSION` bumps three times (Tasks 1, 2 and 3) — a consumer reading a half-migrated
  store sees records of the older shape; the build must rebuild fully, never incrementally, on a
  shape bump. Task 2's bump was found during execution, not planned: the record gains the raw
  `related`, `decisions` and `depends-on` fields, and without the bump an incremental build reuses
  records that carry none of them and resolves no edge of those fields — silently.
- Similarity drift: term maps come from `sections.json`, which is rebuilt on every `build`; a
  suggestion is only as fresh as the index, and the search stamp already says so.
- The exported map is committed: a stale committed map is worse than no map. The header names the
  command and the index state; Task 13 makes regeneration enforced rather than hoped for.
- **The staleness loop.** A document's hash changes on every edit — including the edit that
  accepts a proposal — so an accepted link leaves its document `stale` until the next `pass`. The
  pass is incremental and cheap, but on a base branch the gate asks for it after every
  documentation edit; a project that finds this noisy keeps `linkPass: "report"` and relies on CI
  parity.
- **CI cannot verify coverage.** On a fresh clone there is no ledger, so the CI step runs the pass
  itself and can only prove the machinery works. Coverage is enforced in-session; the committed
  map is the cross-session proof. A committed ledger would close this gap — rejected by default
  (Decision 7), not by principle.
- **Ledger growth.** One entry per canonical document with its proposal list: a corpus of 10k
  documents at k=5 is a few hundred kilobytes, rewritten by every pass. A very large corpus wants
  the pass scoped by prefix — not built here.

## Tasks

### Task 1: the mention edge — backticked paths become graph edges
- Source: D1
- Files: `skills/kb-index/scripts/lib/kb-mentions.mjs`, `skills/kb-index/scripts/lib/kb-mentions.test.mjs`, `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. Write the failing tests first: a body naming `` `docs/a.md` `` (a known document) yields one mention; a path inside a fenced code block yields none; a path relative to the document's directory resolves, a root-relative path resolves, an unknown path yields nothing (a broken *mention* is not a finding — only markdown links are); a self-reference is dropped; an excluded document records `mentions: []` like it records `links: []`; percent-escaped paths decode exactly as `linkTargets` decodes them.
  2. Add the pure extractor `kb-mentions.mjs` — one exported function taking the body, the document path and the known-path set, returning sorted unique paths. No I/O.
  3. Wire it into `buildRecord` as the `mentions` field and bump `INDEX_SHAPE_VERSION` by one. `buildGraph` emits edges of kind `mention` beside `link` and `ref`.
  4. Every consumer that counts edges takes mention edges **and prints the kind it counted**: the orphan computation (in `kb.mjs`'s `auditReport`, which is why the CLI and its test file are in scope), `related`, `path` and hub in-degree. Orphans are reported as two numbers — strict (no markdown link, no resolved relation) and weak (mentions only) — and hub in-degree is split by kind. A mention never turns a document into a non-orphan for the strict count (review ruling 5).
- Interfaces: produces the `mentions` field and the `mention` edge kind — Task 3 (mirrors), Task 5 (graph/backlinks), Task 6 (export) and Task 8 (audit) consume them.
- Risk: touching `buildRecord` and `buildGraph` changes what every hook reads — the shape bump plus a full rebuild is the guard.
- Revert: `git revert` the commit; a rebuild drops the field.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-mentions.test.mjs` → fails (module absent).
- Verify: `node --test skills/kb-index/scripts/lib/kb-mentions.test.mjs skills/kb-index/scripts/lib/kb-core.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs` → pass; then `node skills/kb-index/scripts/kb.mjs build && node skills/kb-index/scripts/kb.mjs audit` → the non-mirror orphan count falls from 195 to **72** when mentions are counted, and the audit prints the strict and the weak number separately (the re-measured target; a deviation is a finding to explain, not a silent pass).
- Commit: `feat(kb-index): harvest backticked document paths as mention edges`
- Done: f01bc9d

### Task 2: every relation field the corpus uses is read; `depends-on` aliases to `depends_on`
- Source: D2
- Files: `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. Write the failing tests first: a record with `related: [X]` and `decisions: [Y]` resolves both into `refs` with their keys; `depends-on: [Z]` resolves exactly as `depends_on: [Z]` does, **emits the canonical key `depends_on`** in the ref (so `statusChainFindings` and `classifyCycle`, which compare `entry.key === "depends_on"`, see it) and keeps both raw spellings on the record; a record carrying both spellings of one token resolves it once; ambiguity still returns candidates and is never guessed; a frontmatter field that is not a relation field is untouched; **a mutual `related:` pair yields no dependency cycle and no status-chain finding**, and a `decisions:` edge to a draft raises none either (D2, Decision 11).
  2. Extend `RELATION_FIELDS` with `related` and `decisions`; read `depends-on` as an alias that normalizes to `depends_on` at resolve time.
  3. Export the two finding lists the audit will print: hyphenated relation spellings, and relation-field **candidates** the resolver does not read — a frontmatter key that is neither a relation field nor a face field, whose value is a string or a list holding, as a whole item, an existing id or slug (D2). A candidate is printed as a candidate, never as a defect.
  4. The prose id adds no record field (D3), but the record now **carries `related`, `decisions` and the hyphenated alias** — so `INDEX_SHAPE_VERSION` is bumped by one (6 → 7) and `kb.mjs.test.mjs` gains the reuse guard: an index written without those fields must not be reused, or an incremental build would silently resolve none of the new edges.
- Interfaces: produces resolved `related`/`decisions` refs and the two finding lists — Task 7 (lint) and Task 8 (audit) consume them.
- Risk: `resolveRefs` is the resolver every relation edge passes through, and two existing checks read every ref key: the new fields would silently widen `statusChainFindings` and `dependencyCycles` — the exclusion tests of step 1 are the guard.
- Revert: `git revert` the commit; the fields stay on disk unread.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-core.test.mjs --test-name-pattern "related"` → fails.
- Verify: `node --test skills/kb-index/scripts/lib/kb-core.test.mjs` → pass; then `node skills/kb-index/scripts/kb.mjs build && node skills/kb-index/scripts/kb.mjs related docs/chains/2026-12-21-hardening-audit-findings/spec.md` → `docs/reviews/2026-12-11-plugin-review.md` appears among the neighbours (the chain's `related:` edge, resolved through the file's **slug** — `resolveRefs` matches ids and slugs; no prose id is involved).
- Commit: `feat(kb-index): read related and decisions relations, alias depends-on to depends_on`
- Done: 4a67f86

### Task 3: mirrors — a canonical document per content hash
- Source: D4
- Files: `skills/kb-index/scripts/lib/kb-mirrors.mjs`, `skills/kb-index/scripts/lib/kb-mirrors.test.mjs`, `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`, `skills/kb-index/scripts/lib/kb-fs.mjs`, `skills/kb-index/scripts/lib/kb-fs.test.mjs`, `.kbindex.json`
- Do:
  1. Write the failing tests first: records sharing a content hash form one group; with `derived: ["roles/**"]` the canonical member is the one outside the globs and every other member carries `mirrorOf`; a group with no member outside the globs, or several, yields no `mirrorOf` and one finding; an empty `derived` list yields no `mirrorOf` at all (a portable default — nothing is guessed); an excluded document keeps its metadata and still participates by hash; **an edge (link, mention or ref) whose endpoint is a mirror is remapped to its canonical document in the canonical view** (D4).
  2. Add the pure module `kb-mirrors.mjs` — grouping by hash, canonical pick, findings. No I/O.
  a group of one record is not a group — five `roles/<role>/README.md` have unique content and no source, so they are canonical documents, not findings.
  3. Read the `derived` field in `readConfig` (default `[]`, same fail-safe as every other list, and the field must be part of the config fingerprint — see Constraints) and apply the pass **before `resolveRefs`**, so a mirror's duplicate id and slug never make a token ambiguous (the canonical view, D4). `mirrorOf` is a record field: bump `INDEX_SHAPE_VERSION` by one (8).
  4. Set `derived: ["roles/**"]` in this repository's `.kbindex.json`; leave every other key untouched.
- Interfaces: produces `mirrorOf` and the canonical-document view — Task 4 (suggest), Task 5 (graph), Task 6 (export) consume it.
- Risk: a wrong canonical pick hides the live document behind a stale mirror — the finding list for ambiguous groups is the guard, and `audit` must print it.
- Revert: `git revert` the commit and drop the `derived` key from `.kbindex.json`.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-mirrors.test.mjs` → fails (module absent).
- Verify: `node --test skills/kb-index/scripts/lib/kb-mirrors.test.mjs skills/kb-index/scripts/lib/kb-core.test.mjs` → pass; then `node skills/kb-index/scripts/kb.mjs build` → the build report names the mirror groups; the corpus counts **275 canonical documents against 662 records** (187 mirror groups, 387 mirror records, 0 findings — the 275 unique hashes re-measured during review; a deviation is a finding to explain).
- Commit: `feat(kb-index): mark derived mirrors and count canonical documents`
- Done: 384f70d

### Task 4: `suggest` — lexical neighbours, read-only
- Source: D5
- Files: `skills/kb-index/scripts/lib/kb-suggest.mjs`, `skills/kb-index/scripts/lib/kb-suggest.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. Write the failing tests first: for a fixture corpus with two documents sharing rare terms, `suggest` ranks them first and reports the shared terms as the reason; a document is never suggested to itself; a mirror is never suggested (its canonical is); an empty or missing `sections.json` answers with an explicit "not indexed" footer instead of building anything; `--json` returns paths, scores and reasons, and **no body text** (the no-body-copies invariant); `--limit` bounds the list; `--orphans` suggests for every canonical orphan; `--all` returns one entry per canonical document sorted by path and writes nothing to disk.
  2. Add the pure module `kb-suggest.mjs`: document-level term maps from the section statistics, df over canonical documents, TF-IDF weights, cosine over an inverted index with a df cut-off, top-k with reasons. No I/O, no dependencies.
  3. Wire `kb.mjs suggest <doc> [--limit n] [--json]`, `kb.mjs suggest --orphans [--json]` and `kb.mjs suggest --all [--json]`; every form reads the index and the sections as held, never builds and never writes.
- Interfaces: consumes `mirrorOf` (Task 3) and the sections store; produces the suggestion list — Task 9 (`--emit-patch`) consumes it.
- Risk: reading `sections.json` as held means a stale index yields stale suggestions — the existing search stamp is the mitigation and must be printed by `suggest` too.
- Revert: `git revert` the commit; the command disappears.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-suggest.test.mjs` → fails (module absent).
- Verify: `node --test skills/kb-index/scripts/lib/kb-suggest.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs` → pass; then `node skills/kb-index/scripts/kb.mjs suggest docs/kb-index-design.md --limit 5` → the list contains `skills/kb-index/SKILL.md` and `docs/guides/knowledge-indexes.md`; and `node skills/kb-index/scripts/kb.mjs suggest --all --json | node -e "…"` → one entry per canonical document, exit 0, and `git status --porcelain` stays empty.
- Commit: `feat(kb-index): suggest related documents from section term statistics`
- Done: 1d31398

### Task 5: the graph as data — `graph --json` and `backlinks`
- Source: D6
- Files: `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`, `skills/kb-index/scripts/lib/kb-core.mjs`
- Do:
  1. Write the failing tests first: `graph --json` returns canonical nodes and typed edges (`link`, `mention`, `ref` with its key), with `--kind` filtering; mirrors appear as nodes only when asked; `backlinks <doc>` lists every document pointing at it, grouped by kind, and an ambiguous argument returns candidates instead of a guess; both commands work on a stale index by printing the same stamp `search` prints.
  2. Add the two commands on top of `buildGraph`, reusing `resolveTarget` for arguments.
  3. Keep the human output short: `backlinks` prints one line per source with its kind and gist-less path; the reasons live in `--json`.
- Interfaces: consumes the mention edges (Task 1) and the canonical view (Task 3); produces the edge list Task 6 renders.
- Risk: none beyond the shared graph code — no record-shape change in this task.
- Revert: `git revert` the commit.
- Verify (red): `node --test skills/kb-index/scripts/kb.mjs.test.mjs --test-name-pattern "backlinks"` → fails.
- Verify: `node --test skills/kb-index/scripts/kb.mjs.test.mjs` → pass; then `node skills/kb-index/scripts/kb.mjs backlinks docs/hooks.md` → a non-empty list, and `node skills/kb-index/scripts/kb.mjs graph --json | node -e "…"` counts edges by kind without error.
- Commit: `feat(kb-index): expose the typed graph and backlinks`
- Done: b6d4860

### Task 6: `export` — the knowledge map as a committed file
- Source: D7
- Files: `skills/kb-index/scripts/lib/kb-build.mjs`, `skills/kb-index/scripts/lib/kb-build.test.mjs`, `skills/kb-index/scripts/lib/kb-export.mjs`, `skills/kb-index/scripts/lib/kb-export.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`, `skills/kb-index/scripts/lib/kb-fs.mjs`, `skills/kb-index/scripts/lib/kb-fs.test.mjs`, `.kbindex.json`, `docs/KNOWLEDGE-MAP.md`
- Do:
  1. Write the failing tests first: `export` prints the map to stdout and writes nothing; `export --write` writes exactly the configured path and nothing else; the header names the generating command and a **deterministic** index state (record count and `INDEX_SHAPE_VERSION` — no timestamp, no git SHA, no build time; two renders of an unchanged corpus are byte-identical); the body carries the canonical tree per directory, hubs with their backlinks, orphans **by kind** (strict and weak), broken edges and mirror groups — paths and counts only, no document prose; a missing index answers with the "not indexed" footer and writes nothing; the generated file is excluded from body indexing **and** listed in `conventions` by the config the same task sets.
  2. Extract `buildIndex` from `kb.mjs` into `lib/kb-build.mjs` — readers only, no writes — so that `export` and Task 13's parity check render from the **same fresh in-memory build** and can never disagree because one of them read a stale `index.json`. Add the pure renderer `kb-export.mjs` over its output and the thin write path in the CLI behind `--write`.
  3. Read the output path in `readConfig` (default `docs/KNOWLEDGE-MAP.md`, malformed → default, plus the unknown-key warning of the Constraints section); set the path, the `exclude` entry and the `conventions` entry in `.kbindex.json`; run `export --write` once and commit the generated file.
- Interfaces: consumes Tasks 1, 3 and 5; produces `docs/KNOWLEDGE-MAP.md`, the artifact a human reads instead of the store, and `kb-build.mjs`, which Task 13's parity check renders through.
- Risk: the first committed map is a snapshot; a stale committed map misleads — the deterministic header plus one regeneration command is the guard, and Task 13 makes it enforced.
- Revert: `git revert` the commit and delete `docs/KNOWLEDGE-MAP.md`.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-export.test.mjs` → fails (module absent).
- Verify: `node --test skills/kb-index/scripts/lib/kb-export.test.mjs skills/kb-index/scripts/lib/kb-build.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs` → pass; then `node skills/kb-index/scripts/kb.mjs export --write && git status --porcelain docs/KNOWLEDGE-MAP.md` → the file is rewritten and no other path is touched; a second `export --write` leaves it byte-identical; `node skills/kb-index/scripts/kb.mjs build` → the map itself is indexed without a body.
- Commit: `feat(kb-index): export the knowledge map as a generated document`
- Done: 9084e96

### Task 7: `lint` — the frontmatter contract for new documents
- Source: D8
- Files: `skills/kb-index/scripts/lib/kb-lint.mjs`, `skills/kb-index/scripts/lib/kb-lint.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. Write the failing tests first: a document without `id`, with a duplicate `id`, with an empty gist, with a hyphenated relation field, with an unresolvable relation token, with an id only in prose, or with a dead markdown link yields exactly one finding each, naming the document and the rule; a clean document yields none; the command writes nothing and exits 0 (a finding is output, not an exit code); `--json` returns the findings structured; a corpus without frontmatter at all yields findings, not a crash.
  2. Add the pure rule module `kb-lint.mjs` over records (and their raw frontmatter fields), reusing the resolver and the link/mention extractors rather than re-parsing. The "id only in prose" rule needs the body: `lint` reads documents the way `audit` already does and passes the bodies in — the scan is the leading bullet block of the body (the corpus's one case sits **after** the first heading), backticked or bare.
  3. Wire `kb.mjs lint [--json]`, scoped by an optional path prefix so a large corpus can be linted by subtree.
- Interfaces: consumes Task 2's findings and the link/mention fields; feeds nothing back into the index.
- Risk: a rule that fires on convention material (`README.md`, templates) makes the report noisy — scope by prefix is the mitigation; exemptions are not built here.
- Revert: `git revert` the commit.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-lint.test.mjs` → fails (module absent).
- Verify: `node --test skills/kb-index/scripts/lib/kb-lint.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs` → pass; then `node skills/kb-index/scripts/kb.mjs lint docs` → names `docs/reviews/2026-12-11-plugin-review.md` for the prose id and the chain documents for the hyphenated relation field.
- Commit: `feat(kb-index): lint the frontmatter contract of documents`
- Done: 5c8fcd5

### Task 8: audit — plan-closure candidates and drift stamps
- Source: D9
- Files: `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. Write the failing tests first: a document carrying `- Files:` lines and no `- Done:` line, whose cited paths have git change dates later than its `last-updated`, yields one closure candidate naming the document and the count of moved paths; a document with a `- Done:` line yields none; a document whose cited paths have not moved yields none; the `drifted` list gains the git date that would be the correct `last-updated`; with no git the classes stay silent (fail-safe, as freshness does today); `audit --json` carries both classes under stable keys.
  2. Implement both classes in the pure core over the data the build already collects (change dates, records) plus the document bodies the audit already reads for chain findings — no new store.
  3. Print both classes in the human audit output next to the existing findings, each line naming its criterion, and print Task 2's two lists beside them — hyphenated relation spellings and relation-field candidates the resolver does not read (a candidate is printed as a candidate, never as a defect).
- Interfaces: consumes the change dates and Task 2's fields; produces two new `audit --json` keys that `docs-audit`'s sanity sweep may read.
- Risk: reading plan-shaped documents is a heuristic — the criterion is mechanical (Files lines, Done lines, change dates), and the output says "candidate", never "closed".
- Revert: `git revert` the commit.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-core.test.mjs --test-name-pattern "closure"` → fails.
- Verify: `node --test skills/kb-index/scripts/lib/kb-core.test.mjs` → pass; then `node skills/kb-index/scripts/kb.mjs audit` → names `docs/plans/2026-12-07-knowledge-control-specialist.md` and `docs/plans/2026-12-13-kb-base-branch-scope.md` as closure candidates.
- Commit: `feat(kb-index): report plan-closure candidates and drift stamps`
- Done: f58e22b

### Task 9: `suggest --emit-patch` — a ready block, never a write
- Source: D5, owner ruling (propose only)
- Files: `skills/kb-index/scripts/lib/kb-suggest.mjs`, `skills/kb-index/scripts/lib/kb-suggest.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`
- Do:
  1. Write the failing tests first: `suggest <doc> --emit-patch` prints a frontmatter block (`related:` with the suggested ids or paths, in rank order, above a score threshold) and a `## Related` markdown variant; it never touches the filesystem (assert the document's bytes are unchanged after the command); a document that already declares a suggested target does not get it again; an empty suggestion set prints an explicit "nothing to suggest" line.
  2. Implement the rendering in the pure module; the CLI only prints.
  3. Document in the command output that the block is a proposal for a human or an agent to paste.
- Interfaces: consumes Task 4's suggestions; produces text only.
- Risk: a suggestion pasted blindly becomes a false edge — the reason line next to each proposed target is what makes review possible, and it must survive into the emitted block as a comment.
- Revert: `git revert` the commit.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-suggest.test.mjs --test-name-pattern "emit"` → fails.
- Verify: `node --test skills/kb-index/scripts/lib/kb-suggest.test.mjs` → pass; then `node skills/kb-index/scripts/kb.mjs suggest docs/docs-sanity-design.md --emit-patch` → a block is printed and `git status --porcelain` stays empty.
- Commit: `feat(kb-index): emit a ready-to-paste related block from suggestions`
- Done: 87c0f8f

### Task 10: `pass` and `coverage` — the link-pass ledger and its verdict
- Source: D10
- Files: `skills/kb-index/scripts/lib/kb-pass.mjs`, `skills/kb-index/scripts/lib/kb-pass.test.mjs`, `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`, `skills/kb-index/scripts/lib/kb-fs.mjs`, `skills/kb-index/scripts/lib/kb-fs.test.mjs`, `skills/kb-index/scripts/lib/kb-suggest.mjs`
- Do:
  1. Write the failing tests first: `pass` writes `.kbindex/link-pass.json` with one entry per canonical document (`path`, `hash`, `proposals`) and nothing else — no prose, no scores, entries sorted by path, proposals sorted, no timestamps; a second `pass` over an unchanged corpus leaves the file byte-identical; a document whose hash changed is recomputed, an unchanged one is reused; a corpus without an index answers "not indexed" and writes nothing; `coverage` derives `unprocessed`, `stale`, `pending`, `linked`, `mentioned` and `no-suggestions` from the ledger and the live records, and a proposal that became a **typed** edge counts as accepted with no ledger change; **a document whose only edges are mentions is `mentioned`, never `linked`** (review ruling 5); `pending` and `mentioned` never fail the verdict; `verdict: pass` exactly when no canonical document is `unprocessed` or `stale`; **`coverage` on an index that diverges from disk answers `verdict: unknown` and prints the stamp `search` prints — never `pass`** (D10); `coverage --json` carries the counts and the verdict and exits 0; a mirror and an excluded document never appear as `unprocessed`; `clean` removes the ledger with the store.
  2. Add the pure module `kb-pass.mjs` — state derivation over ledger plus records — and the thin read/write beside the other store readers in `kb-fs.mjs`. The divergence probe is the one `status` already runs (`kb-staleness.mjs`); `coverage` reuses it, it does not re-implement it.
  3. Wire `kb.mjs pass [--json]` (runs the engine, writes the ledger, prints the summary) and `kb.mjs coverage [--json]` (reads, never writes, never builds).
- Interfaces: consumes Task 3's canonical view and Task 4's proposals; produces the ledger and the verdict — Task 11 (gate) and Task 13 (CI) consume them. The `coverage --json` keys (`unprocessed`, `stale`, `pending`, `linked`, `mentioned`, `noSuggestions`, `verdict`) are a **contract**: the weave plan's planner reads them.
- Risk: a second derived store that survives a `build` could mis-report; the hash comparison, the read-time derivation and the stale-index refusal are the guards — no verdict is ever stored.
- Revert: `git revert` the commit and delete `.kbindex/link-pass.json`.
- Verify (red): `node --test skills/kb-index/scripts/lib/kb-pass.test.mjs` → fails (module absent).
- Verify: `node --test skills/kb-index/scripts/lib/kb-pass.test.mjs skills/kb-index/scripts/kb.mjs.test.mjs` → pass; then `node skills/kb-index/scripts/kb.mjs pass && node skills/kb-index/scripts/kb.mjs coverage` → `unprocessed 0 · stale 0` and `verdict: pass`, with non-zero `pending` and `mentioned` counts reported and not failing; after editing one document without a `build`, `coverage` → `verdict: unknown` with the stale-index stamp.
- Commit: `feat(kb-index): record the link pass and report coverage`
- Done: 1b25574

### Task 11: the gate's third half — an incomplete link pass on base branches
- Source: D11 (Stop gate)
- Files: `hooks/lib/kb-gate-core.mjs`, `hooks/lib/kb-gate-core.test.mjs`, `hooks/lib/kb-gate.mjs`, `hooks/lib/kb-gate.test.mjs`, `skills/kb-index/scripts/lib/kb-fs.mjs`, `skills/kb-index/scripts/lib/kb-fs.test.mjs`, `.kbindex.json`
- Do:
  1. Write the failing tests first: with `linkPass: "enforce"` and a ledger that misses a canonical document or holds a stale hash, the verdict names the count and the command `kb.mjs pass`; with `linkPass` absent or `"report"`, with a **misspelled or malformed** `linkPass` value, with no ledger, with a broken ledger file, with a `verdict: unknown` (stale index, D10), on a non-base branch, or under `stop_hook_active`, the half stays silent; the block carries every half in one message in the existing order, each with its way forward.
  2. Read `linkPass` in `readConfig` (default `"report"`, malformed → default, plus the unknown-key warning of the Constraints section) — **without it the gate can never see the key and the half is dead code**; then add the verdict function beside `digestStaleness` in the core and extend `gateMessage`; the Claude adapter calls it and passes it into the message — no logic of its own.
  3. Set `linkPass: "enforce"` in this repository's `.kbindex.json` (owner ruling of 2026-12-23); leave every other key untouched.
- Interfaces: consumes Task 10's ledger and verdict; the Codex and MiniMax twins follow in Task 12.
- Risk: a new blocking half on a base branch — opt-in config, base-branch scope and silence-on-doubt are the guards.
- Revert: `git revert` the commit and drop `linkPass` from `.kbindex.json`.
- Verify (red): `node --test hooks/lib/kb-gate-core.test.mjs --test-name-pattern "link pass"` → fails.
- Verify: `node --test hooks/lib/kb-gate-core.test.mjs hooks/lib/kb-gate.test.mjs` → pass; then `node skills/kb-index/scripts/kb.mjs pass` on a clean tree → the gate reports nothing to block.
- Commit: `feat(kb-gate): block on an incomplete link pass on base branches`
- Done: 59b7a3c

### Task 12: the same half in the Codex and MiniMax twins
- Source: D11 (Stop gate, the other two hosts)
- Files: `hooks/lib/kb-gate-codex.mjs`, `hooks/lib/kb-gate-codex.test.mjs`, `hooks/lib/kb-gate-minimax.mjs`, `hooks/lib/kb-gate-minimax.test.mjs`
- Do:
  1. Write the failing tests first: each twin blocks with the same message on an incomplete pass under `linkPass: "enforce"` on a base branch, and stays silent in every fail-safe case the Claude adapter covers. The MiniMax twin gains the test file it does not have today, modelled on the Codex one.
  2. Wire the verdict into both adapters — the core owns the logic, the adapters only pass it through. (The MiniMax twin is the bridge to the Claude adapter, so it inherits the half with no code change; what it lacked was the test file, which this task adds.)
- Interfaces: consumes Task 11's core function; nothing downstream consumes it.
- Risk: three near-identical adapters drifting apart — the tests assert the same message from all three.
- Revert: `git revert` the commit.
- Verify (red): `node --test hooks/lib/kb-gate-codex.test.mjs --test-name-pattern "link pass"` → fails.
- Verify: `node --test hooks/lib/kb-gate-codex.test.mjs hooks/lib/kb-gate-minimax.test.mjs` → pass.
- Commit: `feat(kb-gate): carry the link-pass verdict in the codex and minimax twins`
- Done: 3f4f6dd

### Task 13: CI and docs parity — the cross-session proof
- Source: D11 (CI, docs parity)
- Files: `.github/workflows/ci.yml`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/review-code/references/quality.md`, `docs/KNOWLEDGE-MAP.md`
- Do:
  1. Write the failing tests first: with a committed `docs/KNOWLEDGE-MAP.md` that differs from a fresh in-process render, compliance reports it stale and names `node skills/kb-index/scripts/kb.mjs export --write`; with a matching file it passes; with no committed map the check is silent (a project that never exported is not failed); the check writes nothing; a CRLF checkout compares equal after line-ending normalization; **two renders of an unchanged corpus are byte-identical** (no timestamp, no SHA in the header).
  2. Add the parity check to `compliance.mjs` beside the `docs/skill-index.md` check, rendering the map in-process through Task 6's `lib/kb-build.mjs` + `lib/kb-export.mjs` — the same fresh build `export` renders from, no store write, no CLI spawn.
  3. Add one step to the `ci-gate` job: `kb.mjs build`, `kb.mjs pass`, `kb.mjs coverage --json` with an inline check that fails on `verdict: fail` **or** `verdict: unknown` (a stale index after a fresh `build` is a malfunction, not a pass), plus an `audit --json` check that fails on a broken edge or a mirror group without a canonical. Orphans, `pending`, `mentioned` and closure candidates are printed, never failed. The step writes only into the self-ignoring `.kbindex/`, so the "gates leave the tree untouched" step stays green.
  4. **The broken-edge check forced two fixes the corpus needed anyway** (found while running the step): `linkTargets` scanned fenced code blocks, so the template examples in `skills/business-reports/references/update-format.md`, `docs/guides/launch-and-portfolio.md` and `docs/guides/pm-ba-start.md` read as 6 broken links — the extractor now skips fenced lines, the same rule mentions already followed (and `INDEX_SHAPE_VERSION` bumps 8 → 9 so the rebuild recomputes `links`); and one real dead link in `skills/review-code/references/quality.md` (`references/report-sections.md` inside `references/`, resolved to `references/references/…`) is corrected to `report-sections.md`. Its `roles/**` mirrors follow through Task 14's `compliance --fix`.
- Interfaces: consumes Task 6's renderer and Task 10's verdict; produces the CI contract.
- Risk: a parity check over a generated document can fail on the Windows job's line endings — the comparison normalizes them the way `computeHash` does. The other risk is blast radius (Decision 13): from here on, **any** corpus change anywhere in the repository makes `npm test` red until `kb.mjs export --write` runs — including work under the other open plans. The finding text must read as "regenerate the map", never as a defect in the change that added a file.
- Revert: `git revert` the commit.
- Verify (red): `node --test scripts/compliance.test.mjs --test-name-pattern "knowledge map"` → fails.
- Verify: `node --test scripts/compliance.test.mjs` → pass, and `npm test` → exit 0 with the map regenerated by `kb.mjs export --write`.
- Commit: `feat(ci): verify the knowledge map and the link pass`
- Done: 49f9c51

### Task 14: documentation, digests and the role mirrors
- Source: docs-parity gate (F-16), `digestRequired`
- Files: `skills/kb-index/SKILL.md`, `skills/kb-index/references/graph.md`, `skills/kb-index/references/config.md`, `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`, `skills/kb-index/scripts/lib/kb-fs.mjs`, `skills/kb-index/scripts/lib/kb-build.mjs`, `skills/kb-index/scripts/kb.mjs`, `scripts/compliance.mjs`, `docs/kb-index-design.md`, `docs/guides/knowledge-indexes.md`, `docs/skill-index.md`, `docs/KNOWLEDGE-MAP.md`, `roles/**`
- Do:
  1. Document the new commands and fields where the skill already documents its surface: `mentions`, `related`/`decisions`, the `depends-on` alias, `mirrorOf`, `derived`, `suggest`, `graph`, `backlinks`, `export`, `lint`, `pass`, `coverage`, the `linkPass` config and the ledger, and the two new audit classes. SKILL.md stays within 220 lines and 13 KB — detail goes into the references.
  2. Extend `docs/kb-index-design.md` with the evolution record of this work (the measured numbers from "Source of record", the two link kinds, the mirror rule, the export exception to §12) and refresh its digest: `node skills/kb-index/scripts/kb.mjs digest docs/kb-index-design.md` prints the state and the stamp to paste into `digest-of`.
  3. Update `docs/guides/knowledge-indexes.md` so the human-facing guide names the exported map and the propose-only rule.
  4. Regenerate the derived trees: `node scripts/compliance.mjs --fix` (after the source commits of this task) — it rewrites `roles/**` **and** `docs/skill-index.md`, which the SKILL.md frontmatter change makes stale — then rebuild the index once: the refreshed frontmatter changes the documents, and the committed map is regenerated with `kb.mjs export --write` so the parity check of Task 13 stays green.
  5. **The broken-edge check surfaced one more code case**: the new `references/graph.md` shows `[text](path.md)` inside an inline code span, and `linkTargets` only skipped fenced blocks — an inline span is code too, so the extractor now strips inline code spans before matching links (the same shape version 9 covers both). With the mirrors regenerated, `audit --json` reports 0 broken links and 0 mirror findings on this repository.
  6. **The map parity check was proven in a clean clone** (the way CI runs): an untracked draft on the working machine (`git ls-files --others`) made the committed map differ from the clean checkout. The committed map is now rendered from the **tracked corpus only** (`listMarkdownFiles(..., { trackedOnly: true })` → `buildIndex(projectDir, { trackedOnly: true })`), in `export` and in `compliance` alike; the working-tree index keeps including untracked drafts.
- Interfaces: consumes every task's user-visible surface; produces the mirrored `roles/**` trees.
- Risk: SKILL.md is 8 lines under its line budget — a task that appends command documentation without moving detail into references breaks `skill-size`.
- Revert: `git revert` the commit; the mirrors follow with a second `compliance --fix`.
- Verify: `node scripts/skill-size.mjs && node scripts/compliance.mjs && node skills/kb-index/scripts/kb.mjs health` → skill-size and compliance pass, health prints `verdict: pass` (the `docs/*-design.md` digest is fresh again and the map parity holds).
- Commit: `docs(kb-index): document the link graph, suggestions and the exported map` + `docs(kb-index): regenerate the role mirrors, catalog and knowledge map`
- Done: bed8e82, 513ba8e, 8555bc7

### Task 15: full suite green
- Source: plan rule (multi-task plans end with the full-suite gate)
- Do:
  1. Run the whole chain. This task **edits nothing and commits nothing**: a failure belongs to the task that introduced it and is fixed there, in that task's file list — a task without a `- Files:` line opens no scope, so a fix committed from here would be blocked by the gate.
- Risk: none; the task adds no change of its own.
- Verify: `npm test` → exit 0, no previously-passing test regressed; `node skills/kb-index/scripts/kb.mjs health` → `verdict: pass`.
- Done: 7ba8c62 (branch tip). Result on a clean clone of the branch: kb-index + hooks + compliance suites 503/503; whole `npm test` 1327 pass / 5 fail — the same five failures `main` has on this macOS machine (the `/var` → `/private/var` tmpdir symlink in product-index / product-gate / plan-context), confirmed against a clean clone of `main` (1180 pass / 5 fail); on the ubuntu CI job they pass. 147 new tests, none failing; compliance, skill-size, digest health and the CI index step are green in a clean clone; the gates leave the tree untouched.

### Task 16: the review findings of the branch (2026-12-23)
- Source: the branch review of PR #74 — the findings the owner asked to fix on 2026-12-23. This task opens the files the review touched; the fixes themselves are its "Do" list.
- Files: `skills/kb-index/scripts/kb.mjs`, `skills/kb-index/scripts/kb.mjs.test.mjs`, `skills/kb-index/scripts/lib/kb-pass.mjs`, `skills/kb-index/scripts/lib/kb-pass.test.mjs`, `skills/kb-index/scripts/lib/kb-suggest.mjs`, `skills/kb-index/scripts/lib/kb-suggest.test.mjs`, `skills/kb-index/scripts/lib/kb-export.mjs`, `skills/kb-index/scripts/lib/kb-export.test.mjs`, `hooks/lib/kb-gate-core.mjs`, `hooks/lib/kb-gate-core.test.mjs`, `hooks/lib/kb-gate.test.mjs`, `hooks/lib/kb-gate-codex.test.mjs`, `hooks/lib/kb-gate-minimax.test.mjs`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `docs/KNOWLEDGE-MAP.md`, `roles/**`
- Do:
  1. `coverage --json` keeps `stale` a number in every scenario: the divergence object moves to `index` (it collided with the count exactly when the index lags the files), and a project without an index answers the six contract keys with 0 plus `verdict: unknown`.
  2. `export --write` no longer requires a stored index — the render is a fresh in-memory build, and the command compliance names must work on a clean clone; a `knowledgeMap` path that leaves the project (`..`) is refused with exit 2.
  3. `suggest --emit-patch` prints a block that survives the paste: every href is relative to the document's directory, and the `related:` token is the target's id or slug (a path token resolves to nothing — the resolver tokenizes it on "/").
  4. `coverage` counts a document only a mention reaches as `mentioned`, not as `noSuggestions` — the mention is what the reader has.
  5. The knowledge map's edge line names typed edges and mentions separately (a mention is never a typed edge).
  6. The Stop gate's link-pass sentence stops saying "N of N".
  7. compliance's map parity reads the configured `knowledgeMap` path instead of the hardcoded one.
  8. `suggest` without a target is a usage error (exit 2); the usage text names `--emit-patch` and `pass --json`.
  9. A regression test per fix, in the test file of the module it covers; then `node scripts/compliance.mjs --fix` (the derived `roles/**` and `docs/skill-index.md` follow) and `node skills/kb-index/scripts/kb.mjs export --write` (the map parity).
- Interfaces: consumes nothing new; keeps every existing contract — `coverage --json`'s keys stay the weave planner's contract, with `stale` numeric again.
- Risk: the map and the mirrors are derived artifacts — a source change without the regeneration leaves `npm test` red.
- Revert: `git revert` the commit, then `node scripts/compliance.mjs --fix` and `kb.mjs export --write`.
- Verify: `node --test skills/kb-index/scripts/kb.mjs.test.mjs skills/kb-index/scripts/lib/kb-pass.test.mjs skills/kb-index/scripts/lib/kb-suggest.test.mjs skills/kb-index/scripts/lib/kb-export.test.mjs hooks/lib/kb-gate-core.test.mjs hooks/lib/kb-gate.test.mjs hooks/lib/kb-gate-codex.test.mjs hooks/lib/kb-gate-minimax.test.mjs scripts/compliance.test.mjs` → pass; `node scripts/compliance.mjs` → no finding; `npm test` → exit 0.
- Commit: `fix(kb-index): the review findings — the coverage contract, export on a clean clone, a pasteable patch`
- Done: b4c68b7. Result on the branch: the kb-index, hooks and compliance suites pass (272 tests); `compliance` reports no finding and the knowledge-map parity holds; `npm test` 1407 pass / 2 fail — the same two environmental `copy-skills` failures.

## Revert

Undos in reverse execution order, then one post-rollback verify:

- Task 14: `git revert` the docs commit, then `node scripts/compliance.mjs --fix` to bring the mirrors and `docs/skill-index.md` back.
- Task 13: `git revert` the commit — the CI step and the parity check disappear together.
- Task 12, 11: `git revert` each commit; Task 11 additionally drops `linkPass` from `.kbindex.json`.
- Task 10: `git revert` the commit and delete `.kbindex/link-pass.json`.
- Task 9, 8, 7, 6, 5, 4: `git revert` each commit; Task 6 additionally removes `docs/KNOWLEDGE-MAP.md` and drops its `exclude`, `conventions` and path entries from `.kbindex.json`.
- Task 3: `git revert` the commit and drop the `derived` key from `.kbindex.json`.
- Task 2, 1: `git revert` each commit; a `build` drops the new fields, and `INDEX_SHAPE_VERSION` returns to 5.
- After rollback: `node skills/kb-index/scripts/kb.mjs build && npm test` → the index rebuilds on the old shape and the chain is green.
