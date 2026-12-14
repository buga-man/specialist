---
name: product-glossary
description: Maintain the product-level glossary in docs/product/glossary.md — canonical domain terms, definitions a reader outside the project can use, synonyms to avoid, and a term owner — and help check product artifacts for terms that are used but undefined or defined differently. Use when the user asks for a glossary, wants terminology fixed across initiatives, specs, and process maps, or before a spec is reviewed. Not for code identifiers or general programming terms.
---

# product-glossary — one product, one shared vocabulary

Domain terms drift between briefs, initiatives, business specs, and process maps:
one document says "checkout", another says "basket", a third gives the same word
two meanings. This skill keeps one product-level glossary and uses it to surface
undefined or conflicting terms. Specs keep their inline glossary discipline —
the product glossary is the shared source of truth they reconcile with.

## Input

- Existing product artifacts, read through `product-index` or `kb-index` when
  available: `docs/product/`, `docs/specs/`, process maps. Works without code
  or indexes — then check only the files the user names.
- Terms the user supplies or asks to define.

## Flow

1. **Find the product root** — walk up for `.product/product.json`, else the git
   repository root, else the docs-only workspace folder from `project-brief`.
2. **Read the existing glossary** at `<product-root>/docs/product/glossary.md`
   when it exists; never silently rewrite a definition the user has not confirmed.
3. **Collect domain terms** from the artifacts: terms that carry product-specific
   meaning in acceptance criteria, business cases, metrics, initiative
   one-pagers, and process map steps. Ignore general programming terms and code
   identifiers.
4. **Reconcile each term:**
   - **Defined once and consistently** — keep it.
   - **Undefined** — propose a draft definition readers outside the project can
     use, with an owner; ask before saving a new term if the meaning is
     uncertain.
   - **Defined differently in two places** — report both quotes and their paths,
     propose one canonical definition, and record the conflict as a finding for
     the next `brainstorm` amendment or the owner's decision. Never merge
     silently.
   - **Rejected synonym** — list it under the term's `Synonyms / avoid` cell
     so future artifacts stop using it.
5. **Write or update** `docs/product/glossary.md` in the location and format of
   `references/glossary-format.md`. Written in the team's working language.
6. **Validate mechanically:**

```bash
node "<skill-dir>/scripts/glossary-check.mjs" "<glossary.md>"
```

Exit 0 on a clean glossary; exit 1 lists every violation — a missing column, an
empty term, definition or owner, a duplicate term or synonym conflict, or a
bare `TBD`.

## What the glossary is not

- **Not a spec glossary.** A spec's `## 7. Glossary` stays local to that spec;
  the product glossary is shared across artifacts. Conflict between them is
  reported, not silently resolved.
- **Not a data dictionary.** Table and API field definitions belong to the
  system specs; the glossary defines business terms.
- **No invented owners or definitions.** An unknown owner or unresolved meaning
  is `TBD — needs validation via <how>`, never guessed.

## Handoff

`brainstorm` and `process-map` read the glossary at write time; conflicting
terms become findings for their next pass. `readiness-check` does not require a
glossary, but a spec reviewed against one is less likely to be ambiguous.
