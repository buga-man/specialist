# kb-weave — field report of the first large wave (documentation corpus)

- Date: 2026-12-24
- Corpus: `x5/documentation` @ `b5b7290f` — 2,338 indexed records, 2,299 canonical after the
  exclude fix, 39 excluded stubs
- Tooling: `specialist` @ `5a9a22f` (`feat/kb-weave`)
- Scope: one wave over the first batch of 20 strict orphan documents; 44 accepted edges
  and 69 rejections from a live judgment session
- Status: **draft — observations and proposals for the next iteration of the kb-index /
  kb-weave logic.** Not a plan: no tasks are open until the owner picks items from §3.
- Second pass (2026-12-24): §6 re-reads §2 against the code, corrects six points and adds
  O-17…O-31; the implementation plan built from §3 + §5 + §6 is
  `docs/plans/2026-12-24-kb-weave-wave-followups.md` (draft).

## Summary

The tool ran end to end on a foreign corpus without a warning: plan → judge → apply →
verify → record. The **write** path held (44/44 targets resolved, dry-run equal to write,
idempotent block, ledger recorded at the post-apply hash). The **judgment** path and the
**read** path showed the gaps this report is about:

1. lexical candidates miss the true target and drown the judge in noise (the real home of
   an inbox signal was not a candidate at all);
2. the typed edge is write-only — after the wave no command can answer "how are these
   documents connected, and what does following the edge give me";
3. `verify`'s verdict is dominated by corpus-wide baseline noise (252 failed-broken-links
   entries that existed before the wave, 10 of them from excluded stubs), so a clean wave
   still reads `fail`.

A second pass over the session (O-10…O-15, §3 P6) lists the low-cost levers: the flow's
verify/record ordering, body-edit accounting, component closure of batches, scratch
hygiene, ledger durability and a network measure in the report.

## 1. What was run

| Step | Result |
|---|---|
| `kb.mjs build` | 2,338 documents, 495 directories; `digest: 0 fresh, 0 stale, 0 unverified, 2338 none`; `anchor: 2090 with anchor, 248 without`; `gist: 1966 usable, 129 empty`; `id: 1090 unique, 8 duplicated` |
| `kb.mjs coverage --json` | `verdict: pass`; 2,299 documents (excluded stubs dropped) |
| `weave.mjs plan --limit 20 --json` | 20 documents in 1 batch — 2,299 in the working set, ledger empty |
| judge + `apply --write` | 18 documents written; 44 accepted edges (`related` 42, `decisions` 1, `depends_on` 1); 69 rejections; 0 metadata (empty taxonomy in the project config); 0 digests; 0 findings |
| `weave.mjs verify` | wave half clean; verdict `fail` — `audit: broken links 252`, lint findings 1,570 |
| `weave.mjs record` | 20 entries recorded at the post-apply hash |

Owner rulings of the session: exclude local scratch directories (`.pi/**`, `.tmp-*/**`,
`node_modules/**`) from `.kbindex.json`; work sequentially, no scout fan-out; scope = the
first 20 orphans after the exclusion.

The batch's network: 8 inbox signals (22 edges — 8 to `inbox/README.md` and the rest to
their card checklists, a cutover plan, a pricing SDD and two signal↔signal edges), 3
architecture documents (8 edges), 6 `x5key-integration` documents (13 edges), 1
notifications plan (1 edge), 2 documents judged with no accepted edge
(`logging-pii-masking/plan.md`, `SPEC-CORE-005`).

## 2. Observations (evidence)

### O-1. Lexical candidates miss the true target

- `architecture/to-be/inbox/2026-10-05-Ф1-RB-01-вопрос.md` names card Ф1-RB-01; its real
  home — `architecture/to-be/phase-1/refbook/README.md` — was **not** among its 5
  candidates (they were: `05-current-state.md`, `phase-1/platform/README.md`,
  `mfe-shell/001-v2-toggles/design.md`, `06-risks.md`, a sibling signal). The edge was
  added by judgment only.
- `core-integrations-docs/x5key-integration/design.md` got its right neighbours, but
  `logging-pii-masking/plan.md` got five candidates at 0.097–0.102 (all rejected), and
  `disabled-account/plan.md` matched `production-planning…/sonar-dev/plan.md` on the
  verbs «оформить/проверить».
- The documentation pilot of 2026-12-23 saw the same family: 35 of 50 top-5 suggestions
  rejected, every rejection "lexical overlap is not a relation".
- Implementation: `kb-suggest.mjs:114` (`createSuggester`), shared rare terms only;
  `weave-plan.mjs:75` (`planWaves`) passes them through unchanged.

### O-2. Candidates carry no face — every rejection costs a file read

- A candidate in `plan --json` is `{path, score, shared}`. To reject one the judge has to
  open the target: in this batch roughly twenty files were opened, a good part of them
  only to confirm "not the object".
- The wave's faces were thin for body-only documents: inbox signals have no title,
  status, docType or anchor (`anchor: null`); their gist is the raw first lines. The
  format is structured (`тип/карточка/кто/факт/…)` but nothing parses it into the face.

### O-3. Token resolution contradicts its own contract

- `references/decisions.md` says "a path token resolves to nothing", but
  `resolveTarget` (`kb-core.mjs:1697`) accepts an exact path first, then `<path>.md`.
  The wave relied on path targets (all 44 edges), because the slug form is unusable for
  ubiquitous filenames: `README.md`, `plan.md`, `design.md`, `tasks.md` resolve to
  nothing (ambiguous). Eight duplicate ids exist in the corpus as well.

### O-4. The closed vocabulary is narrower than the relations the corpus actually has

- **Partial supersession**: `concept-kong-plugin.md` says «Заменяет: подход из
  `design.md` (OIDC-валидация в svc-iam) для внутреннего контура» — not a full
  `supersedes` (the old document does not say `superseded`, and the replacement is
  scoped). Forced into `related`.
- **Plan → concept/spec**: `plan-kong-x5key-auth.md` implements a concept; no
  `implements` type — judged as `depends_on` (allowed, but reads as "waits for").
- **Decomposition → checklist**: `RB-C/refbook.md` and `RB-E/refbook.md` decompose cards
  of a checklist; no `decomposes` / `part_of`.
- **Protocol**: `inbox/README.md` governs the 8 signals; no `governs`.
- **Settles / addresses**: a signal is answered by a cutover phase (§0.4) or an SDD block
  (PL-P) — no `addresses` / `resolves`, and **no section-anchored targets**: all edges
  point at a whole document, though the relation is to `cutover.md#0.4`.
- **Import origin**: both the MFE audit and the kit-publish plan were imported from the
  same source repo (`source: frontend/mfe-techard/docs/…`) — no `copy_of` /
  `imported_from`; the link had to be argued as `related`.

### O-5. A reason says "why" but not "what it gives", and has no evidence

- The ledger stores only `reason` (one line). The wave's reasons differ in **provenance**:
  - *explicit* — the document says it («Покрывает: интеграции блок C … и refbook блок E»);
  - *identifier* — a shared card/MR id (сигнал Ф2-PL-06b → чеклист платформы Ф2);
  - *structural* — same package (proposal/design/plan/tasks);
  - *semantic* — the judge's inference (audit → same-day kit-publish plan);
  and none of it is recorded. Nor is the `path:line` that proved the edge — a reviewer
  cannot re-check an edge without re-reading both documents.
- Eight of 44 edges are pure protocol (`сигнал → inbox/README.md`). They inflate the
  hub degree of the README exactly like content edges; nothing distinguishes them.

### O-6. The typed graph is write-only

- `apply` renders the accepted edges into a `## Related` markdown block; for kb-index
  this is just a markdown link — the **type and the reason are lost** on read.
  `kb.mjs related/path/graph` know `link`, `mention`, `ref` only.
- The weave ledger (`.kbindex/weave-ledger.json`, 20 entries, types, reasons, rejections)
  is read by no command after `record`. There is no `weave neighbors`, no `weave
  explain`, no `weave context`.
- `SKILL.md`'s flow ends at `report`; nothing tells a later session to consult the
  network it just wrote.

### O-7. The wave verdict is drowned by baseline noise

- `waveVerdict` (`weave-report.mjs:56–73`) fails on any `audit.brokenLinks.length`. The
  corpus had 252 broken links before the wave (242 canonical, 10 from the excluded
  `.tmp-review411` stub); the wave's own edges all resolved. Verdict: `fail`.
- The audit path reads the body of **every** record in the index, excluded stubs
  included (`kb.mjs:1141` `for (const record of records) … readDoc`) — this contradicts
  the skill's hard rule "an excluded document is never read beyond its metadata" and
  makes excluded stubs leak into `broken links` and into `documents: 2338` (vs
  `coverage: 2299`).
- Consequence: a clean wave cannot be distinguished from a dirty corpus; the gate stops
  carrying information.

### O-8. Dormant layers

- **Digests**: 0 fresh of 2,338 — the skill's instruction "read the face and the digest
  first" had nothing to read on any document.
- **Taxonomy**: `.kbindex.json` has no `docTypes` / `statuses` lists; `apply` correctly
  writes neither field — but the run also produces no prompt to configure them, so
  `doc-type`/`status` structuring is silently out of reach.
- **Batch affinity**: the one batch mixed four unrelated groups (architecture / inbox /
  x5key / notifications) because orphans were ordered by path across directories.

### O-9. Leftover inbox signals

- `inbox/README.md` says a parsed signal is deleted in the same MR that folds it into the
  docs. All 8 files are still present, while the QC cutover plan records Фаза 0.1–0.5
  merged by 12.10 (the signal QC-01 is answered). This is an observation for cleanup
  proposals, not a proven defect: intent was not checked.

### O-10. The wave report does not see its own body edits

- The report contract promises "every body edit, quoted from the wave's git diff". This
  wave inserted a `## Related` block into 18 documents, yet the report says **0 body
  edit(s)** and quotes nothing.
- Cause: `verify` collects `editedPaths` from `ledger.bodyEdits` (`weave.mjs:365`), the
  ledger takes `bodyEdits` from the decisions file (`mergeDecisions`), and `apply`
  records nothing there — it prints `+ related block (inserted)` and exits. Nobody fills
  `bodyEdits` for a block the tool itself wrote.
- Consequence: the review surface cannot show what changed in the bodies from the
  report; the reviewer has to read the git diff raw.

### O-11. The write → verify → record order has two traps

- `record` takes the hash from the **index record** (`weave.mjs:132-136`), not from the
  file. The documented order only works because `verify` happens to run `build` first.
  Run `apply --write` then `record` directly: the index is still pre-apply, the recorded
  hash is pre-apply, and every woven document is immediately `stale` — back in the
  working set. `record` has no divergence guard (`plan` does: `indexDivergence`,
  `weave.mjs:446`).
- The other side of the same coin: `verify` reads the ledger, so the first `verify`
  before `record` reported **"Wave over 0 judged document(s)"** — the report exists only
  on the second run. In this session `verify` was run twice to get a report at all.

### O-12. Waves do not close connected components

- The 20 orphans were an alphabetical path slice: four unrelated directories in one
  batch. Six `x5key-integration` documents were judged while their own package siblings
  (`ADR-001`, `concept-kong-plugin`, `plan-pwa-x5key`, `disabled-account/*`) were left
  unjudged; eight signals received links to `inbox/README.md` and checklists, but those
  hubs will not be judged for many waves.
- `plan` shows only the document's **outgoing** edges (`links`/`refs`/`mentions`);
  incoming links and the ledger's already-accepted edges aimed at the document are not
  printed. So a hub later judged blind of the eight documents already pointing at it.
- Symmetric types (`related`, `decisions`) are written on one side only: the signal
  document got `## Related` → checklist, the checklist's block stays empty until its own
  wave.
- Small lever: topological/frontier ordering — after judging a document, prioritise its
  candidate targets and package siblings (and their neighbours); show inbound edges in
  `plan`; treat a symmetric edge as pending reciprocity (record it, report it in `verify`
  as one-sided, or write both blocks).

### O-13. Untracked working directories become canonical documents

- The first build indexed `.pi/`, `.tmp-review411/`, `.tmp-stand-acc/`, `node_modules/`
  as documents: they entered the working set first (9 scratch orphans in the first 20)
  and polluted `audit` with 10 broken links until excluded by hand in `.kbindex.json`.
- `build` walks the filesystem without honouring `.gitignore` or git-tracked state
  (while `export` has `trackedOnly: true`, `kb.mjs:904`). Default to ignoring dot
  directories and `node_modules`, or default the whole index to tracked files with an
  explicit include for local drafts.

### O-14. The ledger's memory is local-only

- `.kbindex/` is gitignored; the weave ledger (accepted edges, rejected candidates,
  reasons) is derived and removed by `kb clean`. After the wave the repository keeps only
  the `## Related` blocks in the documents — the **rejection memory is gone on a fresh
  clone or `clean`**: the same 2,299 documents are unjudged again, and the same noisy
  candidates are re-proposed. For a corpus that takes dozens of sessions this turns
  every re-run into a full re-judge.
- Small lever: make the decisions portable — e.g. a committed ledger export or a
  `weave ledger export/import` — while keeping `.kbindex/` derived.

### O-15. No network health measure in the report

- `coverage` counts a document as `linked` on any markdown link; it does not say what a
  wave did to the web. After this wave coverage moved `pending` 733 → 722 (11 documents),
  but nothing reports: documents with ≥1 typed edge, edges by type, reciprocity share of
  symmetric edges, weak components / orphans remaining, judged coverage (20 of 2,299).
- One short `network:` block in `verify` (or a `weave stats` command) makes every wave a
  measured step and shows where the web is still thin.

### O-16. The weave ledger is not on the agent's default read path

- **No reader.** `grep -rn "weave-ledger" skills hooks extensions prompts` over the
  plugin finds references only inside `skills/kb-weave/**` (SKILL.md,
  `references/decisions.md`, `references/waves.md`, `weave.mjs`, `weave-ledger.mjs`).
  `kb-index` — `search`, `related`, `path`, `graph`, `backlinks`, `kb-index/SKILL.md` —
  never mentions the ledger; `plan-context` neither.
- **The committed trace loses semantics.** `kb.mjs` sees a `## Related` block as ordinary
  markdown links (`link` edges): the type (`related` / `depends_on` / `decisions`) and the
  one-line reason are not parsed into the index. `kb.mjs related` prints the pair without
  the type and without the reason.
- **The ledger is local and transient.** `.kbindex/` is gitignored and `kb clean` removes
  it; a fresh clone or another machine has no ledger at all — only the `## Related`
  blocks survive in git (O-14).
- **No injected instruction points at the graph.** `plan-context` injects the role,
  onboarding, bootstrap and product lines (`product …` names `product search` as the
  place to start cross-repo questions) — nothing names document relations or the ledger.
- **Consequence.** Without the `kb-weave` skill loaded (plugin installed, skill not
  invoked) an agent exploring the documentation has no reason and no command to consult
  the weave graph: search hits carry only the face, `kb.mjs related` loses type and
  reason, and `weave-ledger.json` is never read. The web exists as a judge's journal, not
  as knowledge the agent reaches by default. §5 works this out: visibility and use.

## 3. Proposals

Ordered by value ÷ cost. Each is a self-contained bundle for a future plan.

### P1 — Candidate precision: entities and structure, not words only (must)

- Extract identifiers from the body and face — card ids (`Ф1-RB-09`, `Ф2-PL-06b`),
  MR numbers (`!54`, `MR-7`), service names, ADR codes, contract codes (`К5`, `К21`) —
  build an `entity → documents` map in the index, and offer "shares entity X" candidates
  beside the lexical ones. In this wave that one rule would have produced the
  signal → checklist, plan → block and signal → SDD edges automatically.
- Add structural candidate sources: same package/directory siblings; backlinks
  (`kb.mjs backlinks`); frontmatter `parent` / `source` / import origin.
- Downweight format boilerplate (signal headers «задевает», «сделал», generic verbs) and
  require ≥2 rare shared terms or a minimum score; a short document may yield **zero**
  candidates instead of five at 0.1.
- Put the candidate's face on the candidate object: title/gist line + anchor, so a
  rejection costs no file read.
- Anchor fallback for body-only documents: first heading, or the densest section, or a
  parsed inbox header (`тип/карточка/кто/факт`) into the face.
- Files: `kb-index/scripts/lib/kb-suggest.mjs`, `kb-build.mjs` (face/anchor/entity map),
  `kb-weave/scripts/lib/weave-plan.mjs`, `kb-weave/references/waves.md`.
- Acceptance: top-5 candidate acceptance rate above the pilot's 22% — target ≥40% on the
  same corpus; the inbox batch's checklist targets appear in the top 5; candidate
  rejection opens no target file.

### P2 — Edges with type, evidence and payoff (must)

- Extend the closed vocabulary deliberately: `implements` (plan → concept/spec),
  `part_of` / `decomposes` (decomposition → checklist), `governs` (protocol → documents
  it governs), `amends`, `addresses` / `resolves` (signal → plan phase / SDD block),
  `copy_of` / `imported_from`, partial `supersedes` (scoped replacement, no requirement
  that the old document call itself `superseded`).
- Allow a section anchor in the target (`path#heading-anchor`), rendered as the same
  heading fragment in the `## Related` line.
- Extend the ledger's accepted edge with `evidence` (quote or `path:line` from the
  source) and `provenance` (`explicit` | `identifier` | `structural` | `semantic`);
  render the evidence reference in the report, and compute hubs on `explicit` +
  `identifier` only — protocol edges do not inflate a hub.
- Split the reason into `why` and `payoff` ("why these are connected" + "what following
  the edge gives a reader") — or state a legend in `references/decisions.md` per type
  (depends_on → read before; decisions → rationale; parent → scope) and let the reason
  follow it.
- Files: `weave-ledger.mjs`, `weave-apply.mjs`, `weave-related.mjs`,
  `weave-report.mjs`, `references/decisions.md`.
- Acceptance: the wave's partial-supersession and signal-addresses-phase cases get
  non-`related` types; every accepted edge in a re-judged batch carries provenance and
  evidence; protocol edges no longer change the hub list.

### P3 — A reading surface for the agent: the graph has queries (must)

- `weave neighbors <path> [--type <t>]` — typed edges with reasons and evidence;
- `weave explain <a> <b>` — the shortest chain with edge labels
  (signal → checklist → cutover §0.4);
- `weave context <path|card-id>` — the neighbourhood of an entity across all waves
  (signals, cards, plans, SDDs) as a tree;
- teach kb-index `related` / `path` / `graph` to read the weave ledger's typed edges,
  not only the markdown links in `## Related`;
- add a skill step before `plan`: consult the graph (`weave neighbors` / `kb.mjs
  related`) so a new wave starts from what is already known instead of re-judging.
- Files: new `weave-query.mjs` + `weave.mjs`, `kb.mjs` (`related`, `path`, `graph`),
  `SKILL.md`, `references/waves.md`.
- Acceptance: after a wave, `weave explain` returns the accepted chain with reasons for a
  pair from that wave; `kb.mjs related` shows the edge type; a second wave on the same
  corpus lists fewer orphans than after wave 1.

### P4 — Verification hygiene: separate the wave from the baseline (should)

- `waveVerdict` compares the wave's broken edges with the pre-wave baseline and reports
  them separately: the wave is `fail` only when **its** edges break; the baseline is a
  named finding ("252 pre-existing broken links, 242 canonical + 10 excluded"),
  not the wave's verdict.
- Skip excluded records (and their stubs) in `audit` — never read their bodies
  (`kb.mjs:1141`); align `documents` with coverage's canonical count.
- Report the excluded count in the same place the mirrors count appears.
- Files: `kb.mjs` (`audit`), `weave.mjs` (`verify`), `weave-report.mjs`, tests.
- Acceptance: the documentation corpus run produces `pass` for a clean wave plus a
  baseline finding naming the 252; audit no longer lists `.tmp-review411`.

### P5 — Small fixes (could)

- Resolve the doc/code contradiction on path tokens: either document path as a valid
  token in `references/decisions.md` or make `resolveTarget` refuse it — one of the two.
- In `plan --json`, mark ambiguous slug targets and duplicate ids up front instead of
  leaving the judge to discover `unresolved-target` in `apply`.
- When the project config has no `docTypes`/`statuses`, print one explicit line in
  `apply`/`verify` ("taxonomy not configured — metadata not written"), not silence.
- Stricter batch affinity: do not mix unrelated directories in one 20-document batch.
- For leftover inbox signals: a finding class — "protocol says the file is deleted after
  parsing" — surfaced by `verify` or a `proposals` entry, never applied silently.
- Expose the candidate count: `plan --candidates <n>` (default stays 5) — the top-5
  cut-off hides genuine edges beyond it, and `suggest` has no widening flag.
- Parse a leading `key: value` block (the inbox format `тип/карточка/кто/факт`) into the
  face as pseudo-frontmatter; `title` from the header instead of empty.
- Re-open a judged document when its candidate set changes materially (a new document
  links to it, a candidate target got judged) — today only a hash change brings a
  document back, so a document judged with zero edges never sees the web grow around it.
- Frontmatter-less documents (the inbox signals, the whole `x5key-integration` package,
  the cutover plans) can never receive `id`/`doc-type`/`status` — `apply` refuses to
  create frontmatter, correctly. Record an `add-frontmatter` proposal with a suggested
  block instead of silence; the owner accepts it explicitly.

### P6 — Wave mechanics: close the loop and measure the web (must, cheap)

These are the O-10…O-15 levers; each is a small change with a visible effect on the
next wave.

1. **Body-edit accounting.** `apply --write` reports to the wave what it changed
   (`related-block` inserted/replaced, metadata fields, digest) and `record` persists it
   as `bodyEdits`; or `verify` derives the edited set from the wave's `git diff` instead
   of trusting the ledger. The report must quote the 18 inserted blocks, not "0".
   Files: `weave.mjs` (`cmdApply`, `cmdVerify:344-366`), `weave-ledger.mjs`.
2. **A guard on the record hash.** `record` refuses (or rebuilds) when the index
   diverges from disk, same check `plan` uses (`indexDivergence`); `verify` renders the
   report from a decisions file or is documented as "build → record → verify", so the
   first run is not "0 judged". Test: apply → record without verify → finding or rebuild,
   never a silently stale hash.
   Files: `weave.mjs` (`cmdRecord:109-155`, `cmdVerify`).
3. **Frontier ordering + inbound edges.** `plan` prioritises the candidate targets and
   package siblings of already-judged documents; prints incoming links/backlinks and
   ledger edges aimed at the document beside the outgoing ones; a symmetric edge
   accepted on one side is flagged as pending reciprocity (reported in `verify`, never
   silently mirrored into a document outside the batch).
   Files: `weave-plan.mjs`, `weave.mjs` (`cmdPlan`), `kb.mjs` (`backlinks`).
4. **Scratch hygiene by default.** `build` excludes dot-directories and `node_modules`
   (or honours `.gitignore` / `trackedOnly`) without a config edit; `audit` skips
   excluded records (see P4). Test: a fixture with `.tmp-x/a.md` does not index it.
   Files: `kb-fs.mjs` / `kb-build.mjs`.
5. **Portable ledger.** `weave ledger export <file>` / `import` (or a committed
   decisions file) so rejected candidates and accepted reasons survive `clean` and a
   fresh clone; `.kbindex/` stays derived.
   Files: `weave-ledger.mjs`, `weave.mjs`.
6. **Network block in the report.** `verify` prints `network: judged N/M, documents with
   a typed edge, edges by type, reciprocal share of symmetric edges, orphans remaining,
   weak components` — the number that shows the web getting denser wave by wave.
   Files: `weave-report.mjs`, `weave-ledger.mjs` (aggregation).

Acceptance for P6: a re-run over the same corpus after each item shows the fix in the
report itself — 18 quoted block edits, no "0 judged" first verify, the x5key package's
missing siblings at the top of the next plan, zero `.tmp-*` in `audit`, a `network:` line
present.

### P7 — HTML view of the web for a human (should, after P3)

A web of 2,299 nodes as one force-directed hairball is unreadable — the value is in a
local view around one place, not in the whole corpus. HTML is the right medium for a
**human**; for an **agent** the medium stays JSON/text (P3) — HTML is token-expensive to
read and brittle to parse. One graph model, three renders: **JSON** for the agent,
**HTML** for the human, **Markdown/Mermaid** snippets for paths and chains rendered by
GitLab.

**Owner ruling (2026-12-24): the view is saved — committed to the repository, not left
only in `.kbindex/`.** The generated HTML is a versioned artifact like
`docs/KNOWLEDGE-MAP.md`: deterministic layout, so a re-render is byte-identical and a
parity check can guard it the way the knowledge map is guarded.

What the HTML view is for:

- **ego graph of a document** — click a document, see neighbours grouped by edge type
  with their reasons and evidence; exactly what had to be assembled by hand in this
  batch (signal → checklist → cutover §0.4 → SDD);
- **wave review** — new accepted edges highlighted, rejected candidates faded, reasons
  and provenance on hover; the owner confirms "why these are connected" without reading
  the raw diff;
- **path / chain** between two documents (`explain` as an interactive walk);
- **orphans and components** — where the web is still torn; **hubs** split by edge type
  (the inbox README inflated by protocol edges shows up immediately);
- **sub-tree map** of a package or checklist with its signals (the `x5key` package
  before/after the wave);
- **before/after** comparison of a wave: new blocks, edges, orphans count, component count.

Shape of the MVP:

1. A **pure renderer over the same graph model** the P3 queries use (`graph.json` /
   ledger + index) — no link-inference logic of its own, so the picture cannot disagree
   with the commands.
2. **One static self-contained file**, no server, opens by double click, deterministic
   layout (no random seed): `weave graph --html` / `--prefix <dir>` /
   `--ego <path> --depth N` / `--out <file>`. **Default destination is a configured
   committed path** — the same pattern `.kbindex.json` already uses for `knowledgeMap`
   (e.g. `docs/KNOWLEDGE-MAP.html`); the wave-review page is written next to the wave
   report (`docs/reviews/<date>-<topic>-web.html`, or a configured report dir) and
   **committed together with the wave**. A `--out` into `.kbindex/` stays available for a
   scratch render, but it is not the default.
3. The file embeds a `<script type="application/json">` payload of the same graph —
   the portable data envelope; the agent reads JSON, never the markup.
4. Whole-corpus mode shows **collapsed clusters** (directory / weak component) and
   drills down on click; explicit/identifier/structural edges are shown by default,
   `semantic` is a toggle; colour/thickness by type and provenance; click navigates to
   the document.
5. A wave-delta mode rendered for review — an add-on to the `verify` report, generated on
   demand, written as a committed page beside the wave report; it never edits document
   bodies, only adds its own file to the wave commit.

Risks to design against: the whole-corpus hairball as default (slow and useless at 2,300
nodes), agents reading HTML instead of the text API, a non-deterministic or stale
committed page (guarded by deterministic layout + a parity check on the re-render, the
knowledge-map pattern), and the picture drifting from the real graph (guarded by item 1).

Files: new `weave-graph.mjs` (renderer) + `weave.mjs` (`graph` command), consuming the
P3 model; `weave-report.mjs` (delta mode input); `SKILL.md` (the human step of the wave
report).

Acceptance: `weave graph --html --ego <signal> --depth 2` opens offline and shows the
signal's neighbours with reasons and provenance; a wave-delta page lists this batch's 44
edges and 69 rejections and is committed with the wave; `weave graph --html` for the
corpus collapses to clusters and stays under a few hundred milliseconds; a second render
produces byte-identical output (parity guard), and the committed page appears in the wave
commit's diff.

## 4. Open questions for the owner

1. Should protocol edges (`сигнал → inbox/README.md`) be edges at all, or a different
   field (`follows`) that does not count toward degree?
2. Are section-anchored targets acceptable in `## Related` (`…cutover.md#04-…`)?
3. Provenance in the ledger — enough for review, or should the evidence quote also be
   rendered into `## Related`?
4. Is excluding excluded stubs from `audit` the intent of the exclusion contract, or
   should `audit` keep counting them as a separate "excluded" section?
5. Reason language: the corpus is Russian, the tool output English — one language for
   `reason`/payoff, or the document's language?
6. Configuring `docTypes`/`statuses` on a foreign corpus: who fills the lists (owner),
   and should a wave be allowed to start without them?
7. Should the decisions be portable (P6.5) — a committed ledger/decisions file — or is
   `.kbindex/`-only acceptable when a corpus takes many sessions?
8. Should a symmetric edge (`related`, `decisions`) be written to both sides in one
   `apply` (mutating a document outside the batch), or always deferred to the target's
   own wave with a one-sided finding in between?

Ruled by the owner on 2026-12-24: **the HTML view is saved** — committed to the
repository (corpus map at the configured path, wave-review page beside the wave report),
with deterministic bytes and a parity check — not kept only under `.kbindex/`.

## 5. Visibility and use — how the agent reaches the web without the skill loaded

*Added 2026-12-24 in answer to the owner's question: “we are sure that in the current
implementation an agent/AI researching the documentation will always use
`.kbindex/weave-ledger.json` to understand the relations?” The short answer: no — see
O-16. This section is the design for making it true.*

### 5.1 The situation

“Plugin installed” and “skill loaded” are different states. A fresh session has no
kb-weave skill in context; what it does have is (a) the session-start injection of the
plugin's hooks, (b) the repository's own `AGENTS.md` / skill instructions if it opens
them, (c) the outputs of whatever tool it calls (`kb.mjs search`, `product search`,
plain file reads). Today none of these carries the typed web: the ledger is read by no
command but `weave` itself, and the committed `## Related` blocks are, to kb-index,
ordinary links.

Precedent in the plugin: the product line. `plan-context` appends a one-line hint when
a product manifest is found — «кросс-репо вопросы начинай с \`product search\` …» — and
that is the mechanism that makes an agent use the product layer without loading the
`product-index` skill. The document-graph hint should follow the same shape.

### 5.2 The principle: put the graph where the agent already looks

Three layers, in order of importance; each alone is not enough.

**Layer 1 — data on the default read path (durable, committed).**

1. **Parse `## Related` into typed edges in kb-index.** The line already carries type
   and reason: `- related: [label](href) — reason`. On `build` kb-index reads the marked
   region (`<!-- kb-weave:related --> … <!-- /kb-weave:related -->`; line-anchored, outside
   fences — the same rule `weave-apply` uses) and stores `weave`-kind edges next to
   `link`/`ref`/`mention`, with `type`, `reason` and the source's evidence. Then
   `search`, `related`, `path`, `graph --json` show the web as it was written — on any
   clone, with no ledger and no skill.
2. **Frontmatter documents get typed relation fields too.** kb-index already reads
   relation keys (`parent`, `children`, `depends_on`, `related`, `supersedes`,
   `decisions`). Where a document has frontmatter, `apply` can merge an accepted edge
   into the matching field (token form, id-else-slug) instead of only the prose block —
   the type is the key, the index reads it natively. Frontmatter-less documents (the
   inbox signals, the `x5key` package, the cutover plans) keep the `## Related` block;
   item 1 covers both.
3. **Portable ledger (P6.5).** The rejection memory and provenance must survive `clean`
   and a clone: a committed `weave-ledger` export (or a `decisions/` file) that `plan`
   and `verify` read back. Without it every clone re-judges 2,299 documents and re-pays
   for the same noise.
4. **Search hits carry the neighbourhood.** One short suffix in a search hit when typed
   edges exist (`relations: 2 related, 1 decisions — open the doc or kb.mjs related`)
   makes the graph visible at the moment the agent is already reading a hit, not only
   when it thinks to ask.

**Layer 2 — an always-on instruction at session start (the owner's ask).**

Where: `plan-context-core.mjs` (`hooks/lib/`), the orientation block injected once at
session start by every host — Claude Code `SessionStart`, pi `before_agent_start`
persistent message, Codex and minimax adapters. It fires without the skill being loaded,
which is exactly the gap. A new small block, modelled on `productBlock`:

- **When it speaks:** only when `.kbindex/index.json` exists (nothing is built, no
  work on the hook's part — one `existsSync`, same as `onboardingBlock`). No index →
  silent. `.spec-gate` mode `off` → silent with the other extras (the plugin is off).
- **What it says — two variants:**
  - ledger present (`.kbindex/weave-ledger.json`): «Documentation graph: typed links
    with one-line reasons live in each document's `## Related` block and in
    `.kbindex/weave-ledger.json` — before answering how documents relate, read the
    graph (`node "<plugin>/skills/kb-index/scripts/kb.mjs" related <path>`, plus the
    document's `## Related` block), not guesses.»
  - index only (fresh clone, no ledger): the same, without the ledger clause — the
    committed `## Related` blocks and the CLI are the durable truth.
- **The CLI path is resolved at runtime** from the module's own location
  (`new URL("../../skills/kb-index/scripts/kb.mjs", import.meta.url)` — the
  `hook-kit.mjs` `KB_CLI` precedent), so the line is runnable even when the kb-index
  skill was never loaded. Windows backslashes are normalised to `/`.
- **Size:** one or two lines — `plan-context`'s own contract keeps the block to a few
  lines because it enters every session.
- **Advisory, never a gate:** the line never blocks anything; the existing gates
  (`kb-gate`, `spec-gate`) stay untouched.

Other surfaces checked and rejected as the primary place: `kb-index/SKILL.md` (only
speaks once the skill is loaded — exactly the gap), per-repo `AGENTS.md` (does not
scale, absent in many repos), `dispatch` (only when the agent asks for a role),
`rules/specialist-plan-discipline.md` and `prompts/*` (omp-only), the Stop-gate
message (only when the index is stale). `plan-context` is the only surface that lands
in every host session with the plugin installed.

**Layer 3 — the habit in the skills that are loaded.**

- `kb-index/SKILL.md`: a step «relations first» — `kb.mjs related <path>` / the
  document's `## Related` block before answering «how are these connected»; the
  `## Related` block now yields typed edges after Layer 1.
- `kb-weave/SKILL.md` and `references/waves.md`: before `plan`, look at the graph
  neighbours of the new batch (P3 `weave neighbors` / `weave context`), so a new wave
  doesn't re-judge what is already linked.
- `dispatch/SKILL.md`: the same one-liner when the session starts with no role.

### 5.3 What the instruction must teach

The line is short, so the semantics live in the skill references and surfaces that the
agent already has:

- **read the edge, not the title** — the `## Related` line carries type and reason;
- **types mean different things when you follow them:** `depends_on` → read before,
  `decisions` → rationale, `parent` → scope, `related` → lateral context, `supersedes` →
  the newer document wins, `addresses`/`resolves` (P2) → the signal is answered there;
- **rejected candidates are not connections** — the ledger stores them so they are not
  re-proposed, not so they are followed;
- **ledger is local and derived** — on a fresh clone, read `## Related` (Layer 1 item 1);
  after `kb clean` the ledger is gone.

### 5.4 Evolution of the line

| Version | Line points at | Exists when |
|---|---|---|
| v0 (today, after this change) | `kb.mjs related <path>` + the document's `## Related` block; ledger if present | now |
| v1 (after P3) | `weave neighbors <path>` / `weave explain <a> <b>` / `weave context <card-id>`, kb.mjs `related` shows types+reasons | P3 done |
| v2 (after P7) | same, plus «the visual view is `<committed path>.html`» for the human | P7 done |

The line string lives in one place (`kbGraphBlock`) so its evolution is a one-line diff
and its tests are local.

### 5.5 Verification of visibility

- **Hook tests** (`plan-context-core.test.mjs`): index + ledger → the line names the
  ledger, `## Related` and the CLI; index only → no ledger mention; no index → null;
  `.spec-gate` mode `off` → silent.
- **kb-index tests:** a document with a `## Related` block yields typed edges in
  `graph --json` and `related` prints type and reason; a hand-written `## Related`
  outside the markers is not parsed as a weave edge.
- **Fresh-clone check:** clone the corpus without `.kbindex/`, run `kb.mjs build`,
  open a session — the injected line is present, `kb.mjs related` returns typed edges;
  no ledger file required.
- **Acceptance of the whole layer:** an agent that never loaded `kb-weave` answers
  «как связаны Ф1-QC-05 и cutover-план» by the injected line + `## Related` block
  (signal → checklist → cutover §0.4), not by lexical guessing.

### 5.6 Open questions for visibility

1. Should the line also appear in the `kb-gate` block message (when the index is stale)
   or only at session start?
2. One line always, or only when the repository actually has woven documents (e.g. at
   least one `## Related` block visible in the index)? Before the first wave the kb-index
   has links but no typed edges — the command is still useful, the `## Related` mention
   is premature.
3. If relation fields are written into frontmatter (Layer 1 item 2), should the prose
   `## Related` block stay and duplicate the edge (the current renderer), or shrink to
   only frontmatter-less documents?

### 5.7 Repository files as a carrier: `AGENTS.md` / `CLAUDE.md`

A repository can carry the policy itself in files the host loads at session start.
Confirmed in this session: pi loads the global `C:\Users\bugae\.pi\agent\AGENTS.md`
**and** the project `C:\Users\bugae\dev\x5\documentation\AGENTS.md` into the context
automatically, without any explicit read. The general picture:

| Host | Picks up by itself |
|---|---|
| pi (this session) | `AGENTS.md` — the global user file and the project file |
| Claude Code | `CLAUDE.md` (can import another file with `@AGENTS.md`) |
| Codex | `AGENTS.md` |
| other hosts | differs — assume no single universal name |

Pattern: **`AGENTS.md` is the canon**; `CLAUDE.md` is a thin pointer (`@AGENTS.md`
import when the host supports it, or a short “see AGENTS.md” if it does not) so the two
do not drift into two copies.

What placing the instructions there buys:

- it is read at session start **without the skill being loaded** and without depending on
  the hook; it is visible to subagents started in that repository;
- it is a static “repository constitution”: bootstrap, kb-index, codemap, codestyle, and
  the web rule («document relations: read the `## Related` block / run `kb.mjs related`
  before guessing»);
- the text survives a disabled plugin — so it should name the command/skill, not a
  hard-coded plugin path.

What it does **not** replace, and where it breaks:

1. **Per-repository.** The plugin does not create `AGENTS.md` by itself — it exists only
   where someone committed it; a new repo or a sibling product member may not have it.
   The `plan-context` hook covers every repository where the plugin is installed
   automatically.
2. **Drift.** A static file goes stale the day a command is renamed (`kb.mjs related` →
   `weave neighbors`); the hook generates its line from plugin code and stays current.
3. **No state.** `AGENTS.md` does not know whether `.kbindex/index.json` or the ledger
   exists; the hook can say “the graph exists” only when it does and stay silent
   otherwise.
4. **Tokens.** The file enters every session of every agent; keep it to short pointers,
   not a retelling of the skills.
5. **It is a prompt, not enforcement.** An agent can ignore a line. The guarantee that
   the agent actually sees the web still rests on Layer 1 (kb-index parsing
   `## Related` into typed edges, search carrying relations).

**Hard rule for any implementation: the files may already exist — never delete, never
rewrite or reorder their existing content.** A repository's `AGENTS.md` / `CLAUDE.md`
belongs to its owners; it may hold project rules the plugin knows nothing about. The
plugin may only **add** its instructions, and only **with the user's permission** (the
bootstrap step asks once, no marker is created silently; a missing or declined
permission means the hook line alone carries the policy). Concretely:

- existing file without the managed block → append the block at the end, leaving every
  existing byte untouched; ask the user first;
- existing managed block → replace only the region between its markers
  (`<!-- specialist:start --> … <!-- specialist:end -->`) after permission, and never
  touch a hand-written section that happens to mention specialist;
- a hand-written fragment already covering the same rule → do not duplicate; report
  the overlap as a finding and let the owner decide;
- a symlink or generated copy of `AGENTS.md` as `CLAUDE.md` → treat as the owner's
  artifact, never overwrite.

The proposed mechanics (a future plan, not built):

- **`AGENTS.md` — static repository policy**, a managed block of 8–12 lines created or
  refreshed by the **bootstrap** skill with the user's consent: bootstrap status,
  kb-index map/search/relations, codemap (symbols/calls), codestyle (`CODESTYLE.md`),
  and one line about the web (`## Related` block / graph command — no guessing).
- **`CLAUDE.md`** — a one-line pointer / `@AGENTS.md` import when the host supports it,
  otherwise a short “see AGENTS.md”; never a second copy of the block.
- **`plan-context` hook (Layer 2 above)** — the dynamic line: appears only when index,
  ledger or product exist, carries the current CLI path; it does not duplicate the
  `AGENTS.md` text, it refers to the rule.
- **One source for the command list** — the managed-block template in bootstrap and
  `kbGraphBlock` in the plugin; a `compliance`/doctor check can report a stale managed
  block in the repository (report only, fixing is the owner's decision).
- **Subagents and other members** — when a subagent is sent to another repository, the
  context passes the product root and member (already injected by the product line);
  the target repo's own `AGENTS.md`, if it exists, loads from its workspace — if it does
  not exist, the hook line must be enough on its own.

Keep the layering: `AGENTS.md` / `CLAUDE.md` (always, static, owner-owned) + hook
injection (always, dynamic, plugin-owned) + kb-index parsing of typed edges (the data
they both point at). None of the three replaces the others.

## 6. Second pass (2026-12-24) — the code against this report

The owner asked what is worth building next. §2 was re-read against the working tree of
`feat/kb-weave` (Task 11 of `docs/plans/2026-12-23-kb-weave-specialist.md` in flight,
uncommitted), with two probes: an in-memory `buildIndex` of this repository (688 records,
407 mirrors, 1 excluded, 687 section entries) and a synthetic pair through `planWaves`.
Line numbers are the working tree's; the behaviours are what the tasks depend on. §6.1
corrects what the code already does, §6.2 adds what the first pass did not reach, §6.3
says where each lands in §3.

### 6.1 Corrections — what the code already does

**C-1 — `node_modules` cannot enter the index, and `.gitignore` is already honoured.**
`SKIP_DIRS` (`kb-fs.mjs:24`) drops `.git`, `node_modules`, `.kbindex`, `dist`, `build`,
`vendor`, `.claude` from the git listing (`kb-fs.mjs:108`) and from the walk
(`kb-fs.mjs:246`); `listMarkdownFiles` prefers `git ls-files -z --cached --others
--exclude-standard -- '*.md'` (`kb-fs.mjs:82-100`), so an untracked **and ignored** scratch
directory never enters. What does enter: an untracked **non-ignored** scratch directory
(`.pi/`, `.tmp-review411/`, `.tmp-stand-acc/`) and any **tracked** scratch file; the
no-git fallback walk reads no `.gitignore` at all. O-13 and P6.4 should therefore ask for
dot-directories and `.tmp-*` skipped by default (with an `include` escape), a
`trackedOnly` knob for the working index, and `.gitignore` support in the walk — not for
"honour `.gitignore`", which the git path already does.

**C-2 — the excluded-record rule exists; `audit` is the outlier.** `collectBrokenLinks`
(`kb-build.mjs:180-196`) skips excluded records before reading a body; `auditReport`
(`kb.mjs:1141-1155`) has its own loop that reads every record — excluded stubs and mirrors
included. Two consequences the first pass did not name: a broken link inside a mirrored
document is counted once per mirror, so the baseline is inflated by the derived tree; and
`documents` (`kb.mjs:1213`) counts records, not canonical documents, while
`weave-report.mjs:153` falls back to `documents − canonicalDocuments` for the mirror count
— redefining `documents` as P4 proposes would silently change that line. Add a field
(`excludedDocuments`), do not redefine one.

**C-3 — an excluded document can never be a lexical candidate.** `sections.json` is written
only for non-excluded documents (`kb-build.mjs:115,134`), so `documentTermMaps` never holds
one (probe: 1 excluded record, 0 section entries). The gap is on the other side — O-19.

**C-4 — `kb.mjs backlinks` is a command, not a library function.** P1 lists it as a
candidate source, but `planWaves` is pure and receives data (`weave-plan.mjs:75-82`).
`cmdPlan` must hand it an inbound-edge map built from `buildGraph(records,
{ canonical: true })`; the task must not shell out to the CLI.

**C-5 — §5.2's condition must stay cheap.** `plan-context-core.mjs` may not read
`index.json` at session start (a 64 MiB cap, read by hooks at every Stop). The line's
condition is two `existsSync` calls — `.kbindex/weave-ledger.json` and a small
`.kbindex/weave-edges.json` marker that `build` writes when the index holds at least one
typed edge — not a parse of the index.

**C-6 — P2's `evidence` must not carry a quote.** The ledger's own contract is "one-line
reasons only, never prose, never digest facts" (`weave-ledger.mjs:1-19`), and the standing
rule is *no body text in derived stores*. `evidence` is therefore `path` + `line` (plus
the heading anchor when the target is a section); the quote is rendered by `verify` from
the file at report time, the way the body-edit quotes already are.

### 6.2 New observations

**O-17. The rejection memory is write-only, and already-linked candidates come back.**
`references/waves.md:46-47` promises "Rejections are stored. Without them every run
re-proposes the same noise and pays for it twice." The planner never reads them:
`planWaves` uses `decisions` only for `decided.hash === record.hash`
(`weave-plan.mjs:92-118`), and candidates pass through unchanged
(`weave-plan.mjs:147-151`). Probe: a document re-planned after a hash change still
receives (a) the candidate it rejected in the previous wave and (b) a candidate it already
links to — both at full score. Since a wave's own body edits change hashes, every woven
document re-enters the working set with its whole noise list.

**O-18. A wave has no identity.** The ledger entry is `path`, `hash`, `accepted`,
`rejected`, `metadata`, `bodyEdits`, `proposals`, `digests` — no wave, no order, no
timestamp (`weave-ledger.mjs:130-141`; the file is deliberately timestamp-free so a second
record is byte-identical). Consequences: `verify` renders **every** judged document ever,
not the wave (`weave.mjs:364-366, 399-408`); `apply` without a source applies the **whole
ledger**, rewriting the `## Related` block of every document judged in the corpus
(`weave.mjs:160-164`); "the last wave" is not a thing any command can name.

**O-19. The target side of an edge is unchecked.** The source document is validated
(`weave.mjs:198-211`: unknown, mirror, excluded → finding), the target is not: the
resolver is `resolveTarget(index, target)` (`weave.mjs:190-195`), which returns any record.
Probe: `resolveTarget(records, "docs/KNOWLEDGE-MAP.md")` resolves although `.kbindex.json`
excludes it. So an edge can point at an **excluded** document (whose body must never be
read) or at a **mirror** (`roles/**` — a derived copy that `compliance --fix` rewrites).

**O-20. `resolveTarget` resolves over mirrors; `resolveRefs` does not.** `resolveRefs`
skips `mirrorOf` records when it builds the id and slug maps (`kb-core.mjs:878-886`);
`resolveTarget` filters over every record (`kb-core.mjs:1695-1714`). In any corpus whose
mirrored documents carry an `id`, every id token is `ambiguous` — `apply` refuses the
edge, `kb.mjs related|path|digest|suggest` exit 1. This repository's mirrors carry no `id`
today (probe: none of 407), so the defect is latent here and immediate in a corpus that has
them.

**O-21. An empty reason is written silently.** `normalizeAccepted` keeps an edge with
`reason: ""` (`weave-ledger.mjs:42-58`); `entryFindings` checks the type and the taxonomy
and never the reason (`weave-ledger.mjs:186-228`); `renderRelatedBlock` then writes
`- related: [x](y) — ` with an empty tail (`weave-related.mjs:63-68`). The skill's rule —
every accepted edge and every rejected candidate carries one line — is unenforced at the
write gate, and nothing caps the length, so a paragraph can enter the block.

**O-22. `apply` can delete an edge the document already carries, silently.**
`applyRelatedBlock` replaces the whole marked region with the block rendered from the
entry's accepted list (`weave-related.mjs:128-141`). A later wave that re-judges the
document with a shorter list removes lines from the document with no finding — the exact
thing "never silent" forbids. The same happens when `apply` runs from the ledger after a
re-record (O-23).

**O-23. `record` accepts entries `apply` would refuse.** `cmdRecord` merges the incoming
entries without running `entryFindings` (`weave.mjs:128-139`), so an edge with a type
outside the closed vocabulary, a metadata field with a bad name and an unapproved taxonomy
value all enter the ledger; the document then has a decision at its current hash and
leaves the working set with nothing written.

**O-24. No judged hash, no divergence guard on the write path.** `plan` refuses on a stale
index (`weave.mjs:446-462`); `apply` and `record` do not (`weave.mjs:180-186, 109-115`).
A decisions file carries no hash of the text the judge read, so nothing detects that a
document changed between judging and applying — the tool writes a block into text the judge
never saw, and `record` stamps the post-apply hash as if it had been judged.

**O-25. The report's quotes come from an unstaged diff only.** `waveDiff` runs
`git diff --no-color -U0 -- <paths>` (`weave.mjs:344-353`) — working tree against index.
Stage the wave (`git add`) or commit it (SKILL.md step 8: one wave is one commit) and every
quote disappears with no message: the same failure as O-10, from a second cause.

**O-26. The splitter does not implement the documented affinity, and priority ignores the
ledger.** `SKILL.md:43-44` and `waves.md:16-25` promise batches "by directory affinity";
the code sorts by priority → directory → path and then cuts the ordered list into equal
chunks (`weave-plan.mjs:120-131, 43-61`) — affinity holds only inside a priority band, so
`--limit 20` over orphans from four directories yields one mixed batch (O-8, O-12). And the
priority's in-degree comes from `buildGraph(records, { canonical: true })`
(`weave-plan.mjs:84-90`) — markdown links and resolved refs only, never the ledger's own
accepted edges.

**O-27. `apply` appends the block into an open fence.** `applyRelatedBlock` computes
`fencedLines` for marker detection (`weave-related.mjs:103`) but appends at the end of the
text regardless of fence state (`weave-related.mjs:152-159`). A document that ends inside
an unclosed fence gets the block inside the fence — invisible in the render, and it changes
the fence balance every gate reads (the spec-gate's own "unbalanced fence" finding).

**O-28. The suggester has no stem rule; the search has one.** `searchIndex` falls back to a
stem for words of four characters and more (`kb-core.mjs:1264-1267`); `createSuggester`
compares exact lowercased terms only (`kb-suggest.mjs:126-157`). On a Russian corpus
inflection is the recall loss the first pass read as "lexical overlap is not a relation".
Identifiers survive tokenization as one word (`wordsOf` keeps hyphens,
`kb-core.mjs:1249-1255`), but an entity that appears in a single document is dropped by
`dfMin: 2` (`kb-suggest.mjs:67-69`) — correct for a *shared* entity, fatal for an entity
map that wants to know what a document is about.

**O-29. The plan cannot show a stale digest or the previous decision.** `planWaves` prints
`digest: null` for every state but `fresh` (`weave-plan.mjs:133,146`), so the judge cannot
tell "no digest" from "stale digest whose facts are still on the face"; and a document that
re-enters the working set after a hash change carries no trace of what it accepted or
rejected before, although the ledger holds it.

**O-30. `verify` builds the corpus twice.** `cmdVerify` runs `kb.mjs build` and then
`kb.mjs audit --json`, and `auditReport` starts with its own fresh `buildIndex`
(`kb.mjs:1107`) — every document is read and hashed twice per wave, plus once more by
`lint` (`kb.mjs:945-949`). On 2,338 documents that is the wave's dominant cost; it is
correctness-neutral and worth measuring before it is optimised.

**O-31. Dry-run does not show the block it would write.** `cmdApply` prints
`+ related block (inserted)` and the added frontmatter fields, never the rendered lines
(`weave.mjs:300-322`), although `renderRelatedBlock` has already produced them. The judge
sees the block for the first time in the git diff.

### 6.3 Where this lands in §3

- **P1** gains the stem asymmetry (O-28), an entity map built from the raw text with section
  lines (identifiers are single tokens; single-document entities are dropped by `dfMin`),
  and structural candidates handed in as data (C-4).
- **P2** gains C-6 (evidence is `path:line`, never a quote), an anchor-existence check for
  section targets, and a sequencing note: hubs by provenance need the typed edges of
  Layer 1 first.
- **P3** gains pending reciprocity as a ledger item, so the target's own wave sees the edges
  aimed at it without re-judging.
- **P4** gains C-2: reuse `collectBrokenLinks`' rule, add `excludedDocuments` instead of
  redefining `documents`, and stop counting a mirror's broken links once per mirror.
- **P6** gains the corrections of C-1 (scratch hygiene), the `git diff HEAD` source for the
  quotes (O-25), and the measurement bundle — `network:` plus precision@5, rejection classes
  and a cost line.
- **New P8 — wave identity and ledger integrity** (O-18, O-21, O-22, O-23, O-24, O-27): a
  `wave` on every entry, `verify --wave`, `apply` scoped to the last wave, `record`
  validating what it stores, reasons enforced, removals reported, no append into an open
  fence, a `judgedHash` and the two divergence guards.
- **New P9 — the write path's own review surface** (O-31, and the missing artefact): dry-run
  prints the block it would write; `verify` can write its report to a committed file next
  to the wave (`docs/reviews/<date>-<topic>-wave.md`); the report carries a cost line.
- **New P10 — re-open a judged document when its candidates change** (the last bullet of P5,
  made mechanical): the entry stores a digest of its candidate set, and a document re-enters
  the working set when that digest changes even though its own hash did not.

The implementation plan that lifts §3 P1–P7, §5 and P8–P10 into tasks is
`docs/plans/2026-12-24-kb-weave-wave-followups.md` (draft; the owner approves).

## How to use this document

Lift bundles §3 P1–P4, P6 and P7 into a new implementation plan (one task per bundle or smaller),
keep §2 as the evidence each task refers to, and check the acceptance line of each
bundle against a fresh wave on the same corpus (`C:\Users\bugae\dev\x5\documentation`).
§5 (visibility and use) is the design for the default read path and the always-on
instruction; it pairs with P3 (queries) and P6.5 (portable ledger). §5.7 records the
`AGENTS.md` / `CLAUDE.md` carrier and the hard rule for it: the files may already exist
and are owner-owned — add instructions only with the user's permission, never delete
or rewrite existing content.

§6 is the second pass over the same evidence: read it before lifting a bundle, because it
corrects six points of §2 and adds O-17…O-31, several of which (the write-only rejection
memory, the unchecked target side, the silent removal of an edge, the missing wave
identity) change what a task must do, not only how it is worded. The plan that lifts
§3 P1–P7, §5 and §6's P8–P10 into tasks is `docs/plans/2026-12-24-kb-weave-wave-followups.md`.
