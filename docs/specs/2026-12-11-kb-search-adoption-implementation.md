---
id: 2026-12-11-kb-search-adoption-implementation
parent: 2026-12-11-kb-search-adoption
children: [kb-search-adoption-specialist]
depends-on: []
decisions: []
status: approved
last-updated: 2026-12-11
---

# Index search adoption — implementation specification

- Date: 2026-12-11
- Status: approved — the user approved the implementation spec on 2026-12-11 («Думаю, можно сразу писать план») and skipped the decompositor step: the feature is single-repository, the implementation spec carries the whole change
- Business spec: docs/specs/2026-12-11-kb-search-adoption.md (approved 2026-12-11)
- Repositories affected: specialist (single repository; the pack ships to pi, Claude Code, Codex hosts, but all changes land here)

## 1. System view

The change makes the pack's existing knowledge reachable at zero friction. One handler
library carries the nine tool behaviors; two thin adapters expose it — an MCP stdio
server (all three hosts) and a pi extension that registers the same handlers as native
tools (zero-config delivery through the pack manifest). The CLI gains the two commands
the surface needs (`ask`, `usage`) and counter hooks, so CLI and surface calls are
counted by the same library. The plan-context core (shared by all three hosts) gains
one entry; the eight research skills gain one literal section.

```
agent (pi / Claude Code / Codex)
  │ MCP stdio                          │ pi native (auto-delivered)
  ▼                                    ▼
mcp-server.mjs ────────────────► index-search-tools.ts (pi extension)
  │        (thin adapters, no logic)     │
  └──────────────┬───────────────────────┘
                 ▼
        handler library (one implementation, nine tools)
                 │
   ┌─────────────┼───────────────┬────────────────┐
   ▼             ▼               ▼                ▼
kb-core.mjs   product.mjs    codemap libs     usage.mjs (IO)
(searchWithBody, (fan-out,     (symbol/caller   (.kbindex/ and
 digest, ask)    stamps)        records)         .product/ counters)
                 ▲
CLI: kb.mjs (search, ask, usage, clean) ── same libs, same counter
Injection: plan-context-core.mjs ──► pi extension + claude hook + codex hook
```

Before → after: an agent searching for a spec today loads a skill, resolves a script
path, runs node, parses a table. After: it calls `kb_search` (or `kb_ask`) natively and
gets JSON; a research skill's step 0 makes that the default first move; the counters
turn adoption from a hope into a number.

## 2. Changes by repository

### specialist

- **New skill `skills/index-search/`** — SKILL.md (when to use the surface, the nine
  tools, per-host configuration) plus the server and handler library under
  `scripts/`. [answer #1: placement — new skill; the pack's cross-skill import precedent
  exists: product.mjs imports kb-core at skills/product-index/scripts/product.mjs:42]
- **MCP server** — stdio JSON-RPC subset (initialize, tools/list, tools/call), zero
  dependencies; hand-rolled because the pack carries none. [spec AC9; found: package.json
  has no dependencies field]
- **Handler library** — the nine tool handlers over the existing libraries:
  `searchWithBody`/`searchIndex` (skills/kb-index/scripts/lib/kb-core.mjs:1049,1236),
  digest read (kb-core digest exports :344-411), the new ask assembly, map/related/path
  (kb.mjs:434,633,677), product fan-out (product.mjs), code symbol/caller queries over
  the codemap record contract `{path, exports, imports, symbols, calls}`
  (skills/change-impact/scripts/lib/codemap-core.mjs:7,146). [spec AC1]
- **Pi extension `extensions/index-search-tools.ts`** — registers the same nine handlers
  via `pi.registerTool()`; thin by invariant, no logic of its own. [answer #2: MCP +
  pi-native shim; found: pi extensions register custom tools — host docs extensions.md
  "Custom tools"; the pack manifest auto-delivers extensions]
- **kb.mjs** — new `ask` command (the ask assembly, CLI twin of `kb_ask`), new `usage`
  command (the adoption report: per-week counts, empty-result rate, top queries),
  counter hooks on `search`/`ask`, and `clean` gains the erased-entry count line.
  [spec AC2, AC8, AC10, AC11; found: cmdSearch kb.mjs:353, cmdClean :966]
- **New `skills/kb-index/scripts/lib/usage.mjs`** — the counter IO library (append,
  read, clean-report), the twin of kb-fs.mjs: IO lives beside the pure core, never
  inside it. [found: product.mjs:246 calls kb-core the "pure pipeline"; kb-fs.mjs is
  the existing IO precedent]
- **product.mjs** — counter hook on its search path, writing the product-layer store.
  [spec AC8; answer #3: per-layer stores]
- **plan-context-core.mjs** — one new entry: the search surface name plus corpus size
  (face records and body-tier section records, as the store holds them), emitted only
  when the index exists; the existing missing-index onboarding line stands alone when
  it does not. One edit reaches all three hosts — the pi extension, the Claude Code
  hook, and the Codex hook all import the core. [spec AC7; found:
  hooks/lib/plan-context-core.mjs:85-86 (the missing-index line),
  extensions/plan-context.ts imports buildPlanContext, hooks/lib/plan-context.mjs:9 and
  hooks/lib/plan-context-codex.mjs:8 import the same core]
- **Eight research skills** (brainstorm, system-analysis, system-thinking,
  spec-implementation, test-design, defect-triage, root-cause, bug-hunt) — a
  `## Step 0 — search the index first` section before each skill's flow, naming the
  nine tools and the `kb.mjs search` fallback. The role mirrors under `roles/`
  regenerate from the `skills/` tree via the compliance script and follow in one
  catch-up. [spec AC6; found: the knowledge-control plan records the mirror
  regeneration rule]
- **docs/installation.md** — a new section with the working configuration snippet per
  host (pi: `pi mcp add` / `.pi/mcp.json`; Claude Code and Codex: each host's current
  MCP configuration form, followed at implementation time). [spec AC9; found:
  docs/installation.md carries per-host sections; pi MCP confirmed in host docs
  `pi mcp add`, project servers at `.pi/mcp.json`]

## 3. Contracts

- **C1 — the MCP tool surface**: host agents ↔ the index-search server (and pi agents
  ↔ the native shim, C7). The nine capabilities of the knowledge base as native tool
  calls; purpose — zero-friction search over docs, product, and code.
  - Input fields (every optional parameter mirrors a flag the wrapped CLI actually has — a field with no flag does not exist):
    `kb_search { query, limit?, status?, type?, service?, updatedSince? }`;
    `kb_digest { path }`; `kb_ask { query, limit? }`; `kb_map { dir }`;
    `kb_related { path }`; `kb_path { from, to }`;
    `product_search { query }`;
    `code_symbol { query, member?, limit? }`; `code_callers { name, member? }`.
    [amended 2026-12-11: `kb_search.exclude` and `product_search.limit` are dropped — the wrapped CLIs carry no such flags; exclusions are `-word` tokens inside the query (kb-core.mjs `parseQuery`), and the product `--json` returns every hit. There is no `project` field either: the root comes from the server's env override, else the process cwd.]
  - Return shapes: JSON mirroring the wrapped command's `--json` output — `kb_search`
    returns exactly what `kb.mjs search --json` returns, `product_search` what
    `product.mjs search --json` returns, `code_callers` what `codemap.mjs callers
    --json` returns; `kb_ask` and `code_symbol` extend the same field vocabulary
    (hits, stamp, content lines). [decision D6]
  - Example pair: request `tools/call kb_search {"query": "loss norms"}` → response
    carries the ranked hits JSON (ids, paths, anchors, content lines), no
    server-added prose.
  - Error table: protocol failure (bad request, unknown tool) → JSON-RPC error object;
    a query with no hits → a normal result with an empty hit list, not an error; a
    member without a map, or with a stale map → the "not collected" footer in the
    result, not an error; a project without an index → a "not indexed" footer and no
    build (D4 extended to the doc tools); a
    corrupt counter file → the call succeeds, telemetry skips the line (invariant 2).
  - Limits: result counts default to the wrapped CLI defaults (search: 10); no rate
    limits — the server is local, in-process, per session.
  - Compatibility: additive — a new surface; no existing consumer breaks; hosts
    without MCP configuration never see it.
  - Verified by: the handler tests and the protocol tests in `skills/index-search/` —
    a scripted client completes initialize, lists the nine tools, and calls search
    against the fixture corpus.
- **C2 — the usage counter file**: every counted call ↔ the derived stores. Purpose —
  adoption measurement. [spec AC8; answer #3: per-layer stores]
  - Parties and stores: kb.mjs CLI, product.mjs CLI, and the handler library (both
    adapters run it) append to `.kbindex/usage.jsonl` (repository layer) or
    `.product/usage.jsonl` (product layer).
  - Fields per line (JSON): `host` (the MCP client's reported name — `initialize`'s
    `clientInfo.name` — when the server received one, else the env override the
    servers export, else `cli`); `command` (search | ask | product_search — the
    counted set); `ts` (ISO timestamp); `hits` (integer, the total match count —
    face + body, not the number of shown hits; 0 for empty results); `query` (string,
    truncated to 200 characters). [amended 2026-12-11]
  - Semantics: append-only; one entry per counted call; written only when the layer's
    store existed **before** the call (the CLI builds a missing index itself, so the
    precondition is decided before the search, not after — no index → no counter, and
    telemetry never blocks the call, invariant 2); `clean` erases the file and prints
    the erased count (C6); `build` never touches it; index comparison ignores it
    (invariant 3). [amended 2026-12-11]
  - Example pair: a CLI `kb.mjs search "runbook"` in an indexed project appends
    `{"host":"cli","command":"search","ts":"2026-12-11T18:00:00.000Z","hits":7,"query":"runbook"}`.
  - Error table: malformed line on read → skipped and counted as corrupt in the
    report; unwritable store → the call proceeds, no error surfaces to the agent.
  - Limits: query truncation 200 characters; no rotation or size cap in this feature
    (business spec Open question 3); derived — erasable, never versioned.
  - Compatibility: additive — a new file in existing derived stores.
  - Verified by: kb.mjs integration tests — entry fields, truncation, clean count,
    corrupt-line resilience — in `skills/kb-index/scripts/`.
- **C3 — the ask output**: `kb_ask` / `kb.mjs ask` ↔ the calling agent. Purpose —
  answer a question from digest facts without body reads; deterministic, no prose,
  no language model. [spec AC2, AC3, precedence as amended]
  - Result fields: the hits (C1's search shape); per hit with a digest, the numbered
    facts with § anchors, each marked `fresh` or `STALE` — a stale digest's facts are
    returned marked, never presented as fresh; the body-hash stamp per document; when
    no hit carries a digest in any state, a visible `no digest` marker and the plain
    hits only.
  - Example pair: `kb_ask {"query": "REQ-015 scope"}` over one fresh-digest hit →
    the hit line, its numbered facts with anchors, the stamp; over a digest-less
    corpus → the hits plus the `no digest` marker, nothing attributed to documents.
  - Error table: no fresh digest → the marked-stale facts or the `no digest` marker
    (above), never an error; a document whose digest fails grounding → its facts
    carry the grounding issues from the digest verdict, still marked.
  - Limits: facts come from the top results' digests only — ask never walks deeper
    than the search it started from.
  - Compatibility: additive — a new command and tool.
  - Verified by: fixture tests — one fresh digest, two fresh digests (both returned),
    stale-only (facts marked stale), digest-less (marker present).
- **C4 — the plan-context entry**: plan-context-core ↔ the three hosts' sessions.
  Purpose — every session knows the search surface exists. [spec AC7; found:
  hooks/lib/plan-context-core.mjs:85-86]
  - Content fields: one entry, at most three lines, naming the search surface and the
    corpus size — the number of face records (documents) and the number of body-tier
    section records, as the index store holds them.
  - Semantics: emitted only when the index exists; when it does not, the existing
    missing-index onboarding line stands alone. No per-query content, no document
    bodies. One core edit reaches the pi extension, the Claude Code hook, and the
    Codex hook — all three import it.
  - Example pair: an indexed project → the block gains `Index search: 9 tools
    (kb_search, kb_ask, …) — 2219 documents, 4444 sections indexed.`; a project
    without an index → the entry absent, the onboarding line unchanged.
  - Error table: unreadable store → the entry absent, the block never fails (the
    core's fail-safe doctrine); missing index → onboarding line only.
  - Limits: the whole injection grows by at most three lines.
  - Compatibility: additive within the block's size doctrine; existing plan-context
    tests may need expected-block updates (blast radius: three hosts' hooks).
  - Verified by: plan-context-core unit tests against a fixture project — entry
    present with the store's numbers, absent without an index, growth ≤ 3 lines.
- **C5 — the step-0 marker**: the eight research skills ↔ the skill test and the
  future adherence audit. [spec AC6 as amended]
  - Content fields: the literal section heading
    `## Step 0 — search the index first`, placed before each skill's flow section;
    the body names the nine tools and the `kb.mjs search` CLI fallback. The heading
    is the conformance token — the skill test greps it, the adherence audit reads
    sessions against it.
  - Example pair: brainstorm's SKILL.md gains the section between the intro and
    `## Flow`; a skill without the literal heading fails the skill test.
  - Error table: heading renamed or reworded → the test fails loudly (that is the
    point of the literal); a ninth skill adopting step 0 later → outside the tested
    set until the list is amended.
  - Limits: exactly the eight skills named in business spec AC6.
  - Compatibility: additive per skill file; the agents' behavior changes only
    through the added instruction (approved in the business spec).
  - Verified by: the skill-files test over the eight named skills; the compliance
    script regenerates the `roles/` mirrors from the `skills/` tree.
- **C6 — the clean output**: `kb.mjs clean` ↔ the operator. Purpose — erasure of the
  counters is visible, never silent. [spec AC11 as amended]
  - Output fields: the erased usage-entry count printed by `clean`; a rebuild
    (`build`) leaves the counter file untouched.
  - Example pair: a store holding three entries → `clean` output names `3` erased
    and the file is absent; a store without a counter file → the count reads `0`.
  - Error table: counter file absent → `0` erased, no error; store absent → clean
    behaves as today.
  - Limits: none beyond the store itself.
  - Compatibility: additive — one extra output line; scripts parsing clean's output
    today see a superset.
  - Verified by: the kb.mjs integration test — three entries → "3 erased" and the
    file absent; after `build`, a pre-existing counter file is byte-identical.
- **C7 — the pi native shim**: pi hosts ↔ the handler library. Purpose — zero-config
  delivery of the same nine tools on pi. [answer #2]
  - Interface fields: the same nine tool names, inputs, and return shapes as C1,
    registered through `pi.registerTool()`, each handler delegating to the handler
    library — a skill or doc that names a tool is true on both surfaces.
  - Example pair: a pi session lists `kb_search` without any MCP configuration; the
    call's result matches the MCP surface's on the same corpus.
  - Error table: registration failure → the pack's extension checks fail the build;
    a handler error → the same JSON-RPC-shaped error as C1.
  - Limits: the shim carries no search, ranking, or formatting logic — invariant 6.
  - Compatibility: additive; covered by the pack's extension checks.
  - Verified by: `scripts/check-extensions.mjs` plus a manual pi parity check — the
    nine tools appear and answer like the MCP surface.

## 4. Invariants

1. **kb-core stays pure** — no filesystem writes inside kb-core.mjs; all IO lives in the fs/usage libraries beside it [found] product.mjs:246 "pure pipeline"; kb-fs.mjs is the IO precedent. Checked by: kb-core tests and code review.
2. **Telemetry never breaks the call** — a corrupt, unwritable, or missing counter store degrades to a skipped entry; the searched result still returns [spec AC8; decision D3 record]. Checked by: the corrupt-line and unwritable-store tests (C2 error table).
3. **The counter file is invisible to index comparison** — `status`, `audit`, and the gates' divergence check ignore `usage.jsonl` [found] comparableState at kb-core.mjs:695. Checked by: the status test run after counter writes (C2 semantics).
4. **No body copies in derived stores** — the surface returns pointers and facts; document and code bodies are never copied into `.kbindex/` or `.product/` [found] product-layer-design.md §4 ownership. Checked by: the counter test's field assertion (exactly the five fields, `query` ≤ 200 characters, nothing else) and the handler tests — no tool result carries document or code body text. [amended 2026-12-11: the arch-review pass this invariant named is replaced by those assertions; the feature's blast radius carries no arch-review.]
5. **No auto-build in the code tools** — a missing or stale member map yields the "not collected" footer; the server never builds a map at query time [found] the codemap CLI's auto-build at codemap.mjs:18 is the rejected alternative; decision D4 record. Checked by: the missing-map test asserting no build side effect (C1 error table).
6. **One handler implementation** — the MCP server and the pi shim carry no logic of their own; drift between the two surfaces is a defect [found] decision D2 record; answer #2. Checked by: the protocol tests plus the manual parity check (C7).
7. **The pack stays zero-dependency and under the size budgets** — no added runtime dependency; every new file within the per-file line budget; the new SKILL.md within the skill-size guard [found] package.json has no dependencies; scripts/skill-size.mjs in the test chain. Checked by: `npm test`.

## 5. Data migration and rollback

- Migration: none — no stored data changes shape. The counter files are new, derived,
  and erasable; existing `.kbindex/` and `.product/` stores gain one file they
  already tolerate (invariant 3).
- Rollback: every change is a revertible commit; the MCP configuration is per-host
  and removed by deleting its entry; counter files are erased by `clean`. Nothing
  in this feature is irreversible — no schema, and no public API of the pack changes
  shape for existing consumers (all contracts are additive).

## 6. Impact and risks

- Behavior changes (each with its approved decision):
  - Agents in the eight research skills are directed to search the index before grep
    on docs — the core of the feature. [spec AC6, approved]
  - Every session's orientation block grows by up to three lines when an index
    exists. [spec AC7, approved]
  - `kb.mjs` gains `ask` and `usage` commands; `clean` prints one more line.
    [spec AC10, AC11, approved]
- Blast radius: plan-context-core.mjs feeds three hosts' hooks — one edit, three
  consumers, tests cover all three paths; kb-core.mjs is consumed by kb.mjs,
  product.mjs, and the gates — unchanged here (invariant 1 keeps it that way); the
  eight skills' `roles/` mirrors regenerate through the compliance catch-up, not
  per edit.
- Observability and operations: adoption is visible through the counters and the
  `usage` report (AC10); server misbehavior surfaces as tool errors in the host's
  tool log — the server writes nothing of its own beyond the counters.
- Security and permissions: the server is stdio-local, exposes no network, and reads
  the project with the agent's own trust; the counter file stores the agent's search
  wording — local only, never versioned, never document bodies (spec AC8
  Must-not). No new permissions granted.
- Risks:
  - Hand-rolled JSON-RPC is a real correctness surface (protocol negotiation,
    notifications) — mitigated by the protocol tests (C1) and the zero-dependency
    decision (D7).
  - Dual-surface drift (MCP vs pi shim) — mitigated by invariant 6 and the parity
    check (C7).
  - Query text at rest — the privacy boundary is the spec's (local, truncated,
    wording-only); a future reviewer may tighten it, the boundary is recorded here.
  - ZCode: the pack supports it through hooks; its MCP configuration form is
    unverified — [ambiguous], see Open question 1.

## 7. Review focus

- The counter file inside `.kbindex/` must not disturb anything that lists the store
  (gates, audit, clean's own removal report) — owning check: invariant 3's test.
- Server lifecycle across host restarts and sessions: no state, no ports, no
  daemons — owning check: the protocol test's scripted client.
- The eight skills' mirror regeneration timing (mirrors follow the last source
  commit in one catch-up — a review between edit and catch-up sees stale mirrors,
  by design) — owning check: plan task's extra check.
- skill-size and per-file budgets on the new skill's files — owning check: `npm test`.
- Unowned: long-run counter growth (business spec Open question 3 defers rotation).

## 8. Open questions

| # | Question | Working assumption | Risk if wrong | Blocking |
|---|----------|--------------------|---------------|----------|
| 1 | Does ZCode support MCP configuration, or is it hooks-only for this feature? | ZCode gets the hooks path only; the installation section names it per host as verified | ZCode users lack the surface until a host update | no |
| 2 | The adoption report's home: `kb.mjs usage` (repository store) — product-layer aggregation later? | `usage` reads the project's `.kbindex/usage.jsonl`; product aggregation is a follow-up if adoption demands it | The report misses product-layer calls until the follow-up | no |
| 3 | Does `kb_digest` count toward usage? | No — the counted set is search and ask (spec AC8's wording); digest is a read, not a search | Weekly counts undercount surface usage slightly | no |

## 9. Decisions and rationale

- **D1 — Placement: the new `index-search` skill.** Context: the server serves three
  libraries across two layers; the pack's convention puts executables in skills and
  the cross-skill import precedent exists (product.mjs:42). Decision: a new skill
  hosting SKILL.md, the server, and the handler library. Alternatives rejected:
  inside kb-index (product and codemap tools would live in a docs skill, and its
  SKILL.md would stop being about documentation); top-level `mcp/` (outside the pack
  convention, not covered by the pi manifest, no skill instruction for agents).
  Consequences: the skill-size guard applies to the new SKILL.md; imports cross skill
  boundaries by the established pattern.
- **D2 — Pi surface: MCP plus a native shim.** Context: pi delivers pack extensions
  automatically but reaches MCP servers only through configuration; the feature's
  whole thesis is friction removal. Decision: one handler library, two thin adapters
  — the MCP server (Claude Code, Codex, and MCP-configured pi) and a
  `pi.registerTool()` extension (zero-config pi). Alternatives rejected: MCP-only
  (every pi user pays a configuration step for exactly the friction this feature
  exists to remove); shim-only (no surface for the other two hosts). Consequences:
  a second adapter to keep honest — invariant 6 and the parity check (C7) own that;
  `check-extensions` covers the new extension.
- **D3 — Counter stores: per layer.** Context: product search runs at the product
  root, which may hold no `.kbindex/`; kb calls run inside repositories. Decision:
  each layer appends to its own store (`.kbindex/usage.jsonl`, `.product/usage.jsonl`).
  Alternatives rejected: one file at the git root (cross-layer writes into a store
  the writer does not own; the product root's missing `.kbindex/` makes the choice
  arbitrary). Consequences: the adoption report reads the repository store first
  (Open question 2); product-layer numbers need the follow-up aggregation.
- **D4 — Code tools: no auto-build.** Context: the codemap CLI auto-builds a missing
  or stale map at query time (codemap.mjs:18); the product doctrine forbids
  auto-builds at search time and every product hit carries a freshness stamp.
  Decision: the code tools read the map as held; missing or stale yields the
  "not collected" footer. Alternatives rejected: auto-build (a slow first call inside
  a search, and a second freshness doctrine contradicting C1's stamps). Consequences:
  agents rebuild through the codemap build command themselves; the footer names the
  gap honestly. [amended 2026-12-11: the rule extends to the doc tools — the surface
  checks `.kbindex/index.json` before spawning and answers with a "not indexed"
  footer instead of inheriting the CLI's auto-build; the reason and the footer
  doctrine are the same.]
- **D5 — `ask` exists in the CLI and on the surface.** Context: AC8 counts ask calls
  "through the tool surface or the CLI", and the CLI must be testable without MCP.
  Decision: `kb.mjs ask` and `kb_ask` are the same assembly, counted the same way.
  Alternatives rejected: surface-only (the CLI ask would be uncountable and
  untestable without a server). Consequences: one more CLI command to document.
- **D6 — Return shapes mirror the CLI `--json` contract.** Context: business spec
  Open question 6 left return shapes open. Decision: each tool returns exactly the
  wrapped command's `--json` shape; `kb_ask` and `code_symbol` extend the same field
  vocabulary. Alternatives rejected: a bespoke schema (a second contract to keep in
  sync, and the CLI output the skills quote would drift); human text (untestable,
  the trust problem this feature fixes). Consequences: C1's shapes are pinned to the
  CLI's today — a future CLI change is a coordinated change.
- **D7 — Hand-rolled protocol subset under zero dependencies.** Context: the pack
  carries zero runtime dependencies (package.json); an MCP SDK would be the pack's
  first. Decision: implement the stdio JSON-RPC subset (initialize, tools/list,
  tools/call) by hand, with protocol tests. Alternatives rejected: adding an SDK
  dependency (breaks the zero-dependency posture and the install docs' footprint
  claim). Consequences: the protocol surface is a recognized correctness risk
  (Impact), owned by the protocol tests.

Hard-to-reverse records (2026-12-11 — the feature outlives them):

- **C1's nine tool names and shapes.** Public the moment the pack ships: skill texts,
  installation docs, and the plan-context entry name them. Rejected reversible
  alternative: name-free verify (the builder-check finding — the verify would prove
  nothing). Revert cost: every skill, doc, and test naming a tool.
- **C2's counter schema.** Data written from day one; a field change strands old
  lines. Rejected alternative: the four-field schema (cannot produce the report —
  the builder-check blocker). Revert cost: counter files from the field's life
  (derived and erasable — the cost is the measurement history, not the code).
- **C5's literal marker heading.** A string constant across eight skills and the
  future adherence audit. Rejected alternative: an unspecified "marker phrase" (the
  builder-check finding — the test would pass on fiction). Revert cost: eight files
  plus the audit's vocabulary.

## 10. Amendments

- 2026-12-11 (after the plan review, before execution — four rulings of the owner):
  - **Placement stays `shared`, the reach becomes lazy.** The new skill ships in every
    role plugin while `product-index` is analyst-only and `change-impact` dev-only, so
    the handler library reaches them through a guarded dynamic import that answers with
    the "not collected" footer when they are absent, and the SKILL.md names no foreign
    `skills/<other>/scripts/` path (the role-CLI gate F-10 would flag it).
  - **C1 input fields trimmed** — `kb_search.exclude` and `product_search.limit` have no
    CLI flag behind them and are dropped; no `project` field (env override, else cwd).
    D6's pass-through stays pure.
  - **No auto-build in any of the nine tools** — D4 extends to the doc tools: a missing
    index answers with a "not indexed" footer, never a build.
  - **Counter preconditions** — an entry is written only when the layer's store existed
    before the call, `host` prefers the MCP client's `clientInfo.name`, `hits` is the
    total match count. Invariant 4's check moves from an arch-review pass to the
    counter and handler assertions.