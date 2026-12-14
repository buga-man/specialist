---
id: 2026-12-11-kb-search-adoption
children: [2026-12-11-kb-search-adoption-implementation]
status: approved
last-updated: 2026-12-11
---

# Index search adoption — business specification

- Date: 2026-12-11
- Status: approved — the user approved the spec on 2026-12-11 («Сперва system thinking») and moved to the implementation spec
- Source: user request of 2026-12-11 («прокачка kb-index / product-index — широкие возможности и быстрый поиск нужных спек и кусков кода; агенты почти не пользуются поиском по индексам») + four interview answers of 2026-12-11 (scope, code depth, metric, gate config)
- Slug: 2026-12-11-kb-search-adoption — every downstream spec, review, and plan of this feature carries it verbatim

## 1. Business summary

The framework already builds the knowledge: every repository carries a documentation index (faces, body tiers, digests, link graph), the product layer federates them across repositories, and the code map carries symbol-level records with caller and impact queries. None of it is used the way it was designed to be. An agent in a working session does not recognize "find the relevant spec" as a moment to search the index — it greps, reads whole files, burns context, and still misses the document that answers the question. The index loses twice: once as wasted context, once as missed knowledge (a sibling spec, a recorded decision, a prior plan that would have prevented duplicated or contradictory work).

The problem is not capability — the capability exists. The problem is access and trust: the search surface costs an agent more in the moment than grep (skill load, script path, node invocation), its output looks less certain than a full file read, and no workflow step obliges the agent to try it. This feature makes the existing knowledge reachable at zero friction and makes searching the default first move of research work:

1. A native tool surface (MCP server) over everything that already exists — document search, digest reads, an ask mode that answers from fresh digests, map and graph commands, product fan-out search, and code symbol/caller queries.
2. An answer mode (`ask`) that returns digest facts with anchors, so "what does this document require" is answered without opening a single body.
3. A mandatory step 0 in the research skills: search the index before falling back to raw grep on documentation.
4. A session-context line that reminds every session the surface exists and how big the corpus is.
5. Usage counters, so adoption is measured instead of hoped for.

Value: agents find the right spec, decision, plan, or code chunk in one cheap call instead of a grep-and-read spiral; the knowledge base earns its keep; the owner sees, in numbers, whether it does.

## 2. Scope

- In scope:
  - An MCP (stdio) server exposing the existing kb-index, product-index, and codemap capabilities as native tools: search, digest, ask, map, graph (related/path), product search, code symbol query, code callers/impact query.
  - The `ask` mode: deterministic assembly of search hits + fresh-digest facts + anchors; no language model inside the framework scripts.
  - A mandatory step 0 (search before grep on docs) in the fixed list of research skills.
  - A plan-context injection line naming the surface and the corpus size.
  - Usage counters for every search/ask/tool call in the derived store.
  - Installation documentation with working configuration snippets for the three supported hosts (pi, Claude Code, Codex).
- Out of scope (explicit):
  - Embeddings / semantic search tier — deferred (answer #1: adoption first).
  - New code parsers — Python and Rust codemap support belongs to its own approved plan (`2026-12-10-codemap-python-rust.md`); this feature only exposes queries over whatever the map holds.
  - Third-party code-intelligence integrations (Serena, codegraph, LSP servers) — surveyed 2026-12-11, not adopted; the framework's own symbol contract already covers JS/TS.
  - Contract search and cross-repo traceability in the product layer (the D1/D2 ideas) — deferred.
  - Typed requirement-chain assembly (one call: REQ → spec → plan → test cases) — existing graph commands are exposed; chain assembly is deferred (Open question 1).
  - Any change to the index formats, the digest contract, or the gates' blocking behavior.
- Assumptions:
  - The server is built once, host-agnostic (bare Node, stdio), piloted on pi, with documented configuration for the other hosts — the pack's portability doctrine.
  - The pack carries zero runtime dependencies today; the MCP protocol subset is hand-implemented and covered by its own protocol tests (criterion 9). Pi consumes MCP servers per its host documentation; the Claude Code and Codex snippets follow each host's current documentation at implementation time.
  - `ask` composes facts, not prose: the script returns hits and digest facts; the agent writes the answer.
  - The step-0 skill list is fixed in criterion 6; a skill outside the list keeps its current behavior.
  - Usage counters live in the derived store: local, erasable, never versioned.
- Constraints & dependencies:
  - The pack stays portable: no host-specific runtime dependency; Claude Code and Codex keep working through the existing hooks.
  - Code-style caps hold (per-file line budget per CODESTYLE); the server is a thin surface over the existing library, not a new engine.
  - No collision with the open plans: the digest/health functionality of `2026-12-07-knowledge-control-specialist.md` is already implemented and is consumed as-is; the codemap parsers of `2026-12-10-codemap-python-rust.md` are not touched.
  - The derived-store doctrine holds: document and code bodies are never copied into derived stores — this feature adds pointers and facts, not copies.

## 3. System context (as-is)

- The documentation index exists per repository: face tier (id, title, gist, anchor, path, frontmatter), body tier (BM25 over sections), digest layer (3–8 grounded facts per document, freshness-stamped), link graph (neighbors, shortest path), health contract, audit. [found] `skills/kb-index/SKILL.md`; commands in `skills/kb-index/scripts/kb.mjs` (build, search, map, digest, health, related, path, audit, status).
- The product layer federates member repositories: manifest, catalog with commit stamps, fan-out search over members' `.kbindex` and `.codemap` with per-hit `fresh|STALE` stamps. [found] `docs/product-layer-design.md` §2–§6; `skills/product-index/scripts/product.mjs`.
- The code map holds a symbol-level record contract `{path, exports, imports, symbols, calls}` with graph queries (callers, impact, deps, cycles) for JS/TS. [found] `docs/plans/2026-12-10-codemap-python-rust.md` (P1); `skills/change-impact/scripts/`.
- Session context is injected by the plan-context hook: open tasks, spec-gate status, product block. [found] `extensions/plan-context.ts`, `hooks/lib/plan-context-core.mjs`.
- The kb-gate blocks the end of a turn while the index is stale or digests are below contract. [found] `extensions/kb-gate.ts`; `docs/kb-index-design.md` §8.
- The framework ships to three hosts through extensions (pi) and hooks (Claude Code, Codex). No MCP server exists in the pack today. [found] `extensions/`, `hooks/hooks.json`, `hooks/hooks-codex.json`; absence: no MCP configuration anywhere in the repository.
- The observed pain — agents rarely invoke index search, defaulting to grep — is a user report, not yet a measured fact. [assumption: user observation of 2026-12-11; the usage counters of criterion 8 will ground it after one week]
- No usage telemetry exists in any derived store today. [found] `.kbindex/` contents; `docs/kb-index-design.md` §4 (artifacts list).

## 4. Acceptance criteria

1. When a connected agent host lists the tools of the search server, the surface exposes exactly these nine named tools: `kb_search` (document search), `kb_digest` (digest read), `kb_ask` (ask mode), `kb_map` (directory map), `kb_related` (neighbours of a document), `kb_path` (shortest chain between two documents), `product_search` (cross-repo fan-out), `code_symbol` (symbol query over the code map), and `code_callers` (caller query over the code map). (must) — Verify: integration test — the server starts over stdio against the fixture corpus, `tools/list` contains these nine names, and `kb_search` on a query returns the first five results of the CLI's ranked merged list (face and body tiers under the CLI's ranking rules), compared by document path — not by id, which is not unique — with the same ordering. Must-not: the server defines no index format and no search ranking of its own — it is a surface over the existing library.
2. When a query matches documents whose digests are fresh, the ask mode returns the numbered facts of every fresh-digest hit among the top results — not only the first — each with its § anchors and body hash stamp, and the caller can answer the question without opening the document bodies. (must) — Verify: fixture integration test — `ask` on a corpus with one fresh digest returns the fact lines, the anchors, and the stamp; a fixture with two fresh-digest hits returns both documents' facts; a case where the only digest is stale returns its facts explicitly marked stale. Must-not: the script contains no language-model call and generates no prose answer of its own.
3. If no hit in the result carries a digest in any state, then the ask mode returns the plain search hits and states explicitly that no digest exists for them; where a digest exists but is stale, criterion 2's stale case governs and this criterion does not apply. (must) — Verify: fixture test on a digest-less corpus — output carries the hits and a visible "no digest" marker; the output contains no sentence attributed to a document that has no digest. Must-not: the ask mode never composes prose and presents it as document knowledge when the digest layer is absent.
4. While a product member is stale or uncataloged, every cross-repo hit returned through the product search surface carries the member's honest stamp (`name@head · fresh|STALE` or `uncataloged`), and the footer names what was not collected. (must) — Verify: fixture test — product search with one member moved after the last build shows that member's hits stamped STALE; the stamp text matches the catalog record. Must-not: no hit is returned without a stamp, and no stamp is silently upgraded to fresh.
5. When a code symbol query or a callers query is issued through the surface (or through product fan-out), the system returns the map's records — symbol hits with file and line, caller lists — exactly as the map holds them, without claiming language coverage; if a member has no map, or the map holds no record for the query, the result names what was not collected instead of failing. (must) — Verify: fixture test — a JS/TS fixture corpus returns symbol and caller hits; a query against a member without a map returns the "not collected" footer, exit-clean, no error. Must-not: this feature adds no parser for any language and no language field to the record contract — Python/Rust support arrives through the separate codemap plan without changing this criterion's outputs.
6. The system shall include in each skill of the fixed list — brainstorm, system-analysis, system-thinking, spec-implementation, test-design, defect-triage, root-cause, bug-hunt — an opening step carrying the literal marker heading `Step 0 — search the index first`, which directs the agent to search the index surface — the nine named MCP tools or the `kb.mjs search` CLI — for the task's wording before falling back to raw grep on documentation. (must) — Verify: test over the skill files — each of the eight named skills contains the literal marker heading and names the search surface; the list in this criterion is the tested set. Must-not: step 0 does not override an explicit user instruction to search a specific way, and does not apply to skills outside the list.
7. When a session starts with the plan-context hook active and the project's index exists, the injected block carries one entry naming the search surface and the corpus size: the number of face records (documents) and the number of body-tier section records, as the index store holds them. (must) — Verify: unit test of the plan-context core against a fixture project — the entry contains both numbers as stored; when no index exists the existing missing-index reminder stands alone and the new entry is absent; the whole injection grows by at most three lines. Must-not: the entry contains no per-query content and no document bodies.
8. The system shall record every search and ask call — whether issued through the tool surface or the CLI, because both run the same library — as one usage entry: host (the client's reported name where the host provides one, otherwise `cli`), command, timestamp, hit count, and the query text truncated to 200 characters; entries are appended to a counter file in the project's derived store. (must) — Verify: integration test — after three known calls (two through the CLI, one through the surface) the counter file holds three entries with the five fields, and a query longer than 200 characters appears truncated at exactly 200. Must-not: counters never leave the machine and are never versioned; the query field stores the agent's search wording, never document bodies.
9. The system shall carry, in its installation documentation, a configuration snippet for each supported host (pi, Claude Code, Codex) following that host's current MCP documentation, and the server shall implement the stdio JSON-RPC subset the protocol needs — initialize, tools/list, tools/call — with a bare Node runtime and no added dependency. (must) — Verify: protocol tests over the implementation — a scripted client completes initialize, lists the nine tools, and calls `kb_search` successfully against the fixture corpus; manual — the pi snippet is followed on the pilot host and the surface appears in its tool list; the other two hosts' snippets are checked by the owner at install time. Must-not: no snippet or the server requires a package installation beyond the pack's existing dependency footprint.
10. Where the owner asks for an adoption report, the system should print per-week call counts, the empty-result rate, and the most frequent queries from the counter's query field. (should) — Verify: manual — run the report command against a fixture counter file, the three outputs appear.
11. The system shall make the erasure of the counters visible: the `clean` operation names the number of erased usage entries in its output, and a rebuild operation leaves the counter file untouched. (must) — Verify: integration test — after `clean` on a fixture store holding three entries, the output states three erased and the file is absent; after `build`, a pre-existing counter file is unchanged. Must-not: no store operation deletes the counters silently.

## 5. Business cases

### Case: The analyst finds the spec instead of reading files (P1)
1. An analyst agent receives "what are the acceptance criteria for the processing-loss norms".
2. The research skill's step 0 sends it to the search surface; the query hits the business spec whose digest is fresh.
3. The ask mode returns the digest's facts with anchors; the agent quotes the criteria from the facts and opens at most the one body section carrying the exact wording.
4. Outcome: the right document is found in two cheap calls; no whole-file reads; the answer cites anchors.

### Case: The implementer discovers the sibling work (P1)
1. A developer agent starts an implementation task in a repository whose docs hold a prior plan, a recorded decision, and a sibling spec for the same area.
2. Step 0 search surfaces all three; the digests answer whether the work is already decided.
3. Outcome: the agent reuses the recorded decision instead of re-deciding; duplicated or contradictory work is avoided — the failure mode the user observed.

### Case: The cross-repo question with honest freshness (P2)
1. A question spans two member repositories (contract in one, frontend in the other).
2. Product search fans out over both members' indexes and maps; each hit carries its member stamp; one member is stale, and its hits say so.
3. Outcome: the agent gets the answer with a visible trust label per member and knows what to rebuild.

### Case: The code chunk without grep (P2)
1. An agent needs "who calls the resolve operation" in a member repository.
2. The callers query over the member's code map returns the caller list with file and line.
3. Outcome: one call replaces a grep spiral; for a member whose map covers no language, the agent gets the "not collected" footer and falls back deliberately.

### Case: The owner measures adoption (P3)
1. Two weeks after release, the owner reads the usage counters (and the adoption report, if criterion 10 landed).
2. The numbers show calls per week and the empty-result rate.
3. Outcome: adoption is a fact, not a hope; a high empty-result rate points at missing aliases or gists — a documented follow-up, not a guess.

## 6. Success metrics

- Metric: search/ask calls per week (usage counters). Baseline: the first week after the counters exist — expected near zero, which is itself the measurement of the old state. Target: non-zero and growing week over week from week 3 after release; measured weekly from the counter file.
- Metric: empty-result rate of searches. Baseline: week 1. Target: below 20% by week 4 — a higher rate means the corpus or the aliases need work, and the report names the queries.
- Metric: step-0 adherence. Manual check two weeks after release: audit five documentation-heavy sessions; at least four begin with a search call. Measured once, by the owner, from session logs where the host keeps them.

## 7. Glossary

- **Face** — a document's index record: id, title, gist, anchor, path, frontmatter fields. Searching faces is searching what a document says about itself.
- **Digest** — 3–8 grounded facts in a document's frontmatter, each anchored to a heading, freshness-stamped against the body. A fresh digest answers "what does this document require" without the body.
- **Ask mode** — this feature's deterministic surface: search hits + fresh-digest facts + anchors, composed for the agent to answer from. It returns facts, never prose.
- **Code map (codemap)** — the per-repository derived symbol-level record of files: exports, imports, symbols, calls, plus graph queries (callers, impact, deps, cycles).
- **Step 0** — the opening search step this feature adds to the fixed list of research skills: search the index surface before raw grep on documentation.
- **Usage counters** — the per-call telemetry this feature adds to the derived store: host, command, timestamp, hit count, and the query text truncated to 200 characters.
- **Fresh / STALE / uncataloged** — the product layer's trust stamps: catalog head matches the member's live head / the member moved after the last build / the member joined after the last build.

## 8. Open questions

| # | Question | Working assumption | Risk if the assumption is wrong | Blocking |
|---|----------|--------------------|---------------------------------|----------|
| 1 | Typed requirement-chain assembly (one call: REQ → spec → plan → test cases) — expose the existing graph commands only, or build the chain walk? | v1 exposes related/path; chain assembly is a v2 candidate once adoption is measured | Users miss a one-call chain; the workaround is two or three commands, which exists today | no |
| 2 | Is the step-0 skill list of criterion 6 final? | The eight named research skills are the set; role-entry skills route to them anyway | Some research-heavy skill outside the list stays grep-first; adding a skill later is a one-file edit | no |
| 3 | Usage-counter retention — rotation or size cap for long-running corpora? | No cap in v1; the store is derived and erasable, the file grows by one line per call | The counter file grows on very busy corpora; erasable by design | no |
| 4 | Where the server lives in the pack | A system-thinking decision; the nine tool names are fixed by criterion 1, the placement is not | None — placement does not change any criterion | no |
| 5 | Should the plan-context line carry per-repository corpus stats or the global one? | One global line (criterion 7); per-repo detail would blow the 3-line budget | Weaker locality signal in the reminder line | no |
| 6 | Return shapes of the nine tools (structured vs text, field sets) | Fixed at system-thinking against the CLI's existing `--json` contract — the surface mirrors it | The surface could diverge from the CLI output the skills quote | no |

## 9. Decisions and rationale

- **2026-12-11 — v1 is adoption, not new capability** (user, answer #1). The MCP surface, ask mode, step 0, injection, and counters go in; the semantic tier, contract search, and cross-repo traceability are deferred. Rationale: the stated pain is that agents do not use what exists; building more capability on top of an unused foundation multiplies the waste. The deferred ideas are recorded here so a later feature can pick them up with the adoption numbers as evidence.
- **2026-12-11 — code chunks through the existing symbol contract** (user, answer #2). The map's symbol records and caller/impact queries become first-class surface; no new parser is built. Rationale: the contract already exists for JS/TS, and Python/Rust parsers are a separate approved plan — this feature would duplicate it.
- **2026-12-11 — ask is deterministic, no LLM inside the scripts** (assumption confirmed by the pack's doctrine). Rationale: framework scripts are testable and offline; composition belongs to the agent that holds the question. A script that generates prose would be untestable and would break the grounded-facts contract of the digest layer.
- **2026-12-11 — adoption measured with plain counters, not host-specific tool-call ratios** (user, answer #3). Rationale: portability — the counters work on all three hosts; a tool-call ratio metric would bind the feature to pi's extension API.
- **2026-12-11 — repository configuration: `.spec-gate` set to off** (user, answer #4). Rationale: this feature edits skills and extensions across the pack, outside the file lists of the 47 open plan tasks; a soft gate would block the feature's own work without protecting anything — the repository's structure (specs, plans, codestyle, index) is already in place.

## 10. Amendments

- 2026-12-11: draft refined after the builder-check scout pass, before approval — the nine tool names fixed, the counter schema gained the query field with its privacy boundary, ask precedence between fresh and stale stated, code-map coverage wording aligned with the record contract (no language field), clean semantics made falsifiable, the hand-rolled protocol and zero-dependency constraint made explicit (no criterion's intent changed).
- 2026-12-11: approved by the user; Open questions 4 (server placement) and 6 (return shapes) resolved by the implementation spec — decisions D1 (new `index-search` skill) and D6 (mirror the CLI `--json` shapes). The table rows above stay as the record at approval; no criterion changed.