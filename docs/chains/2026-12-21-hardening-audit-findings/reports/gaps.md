# Gaps report — hardening-audit-findings spec chain (system + repo tiers)

- Date: 2026-12-22
- Scope: `docs/chains/2026-12-21-hardening-audit-findings/spec.md`,
  `system.md`, `repos/specialist.md` (Mode A, second pass — system and repo
  specs before `implementation-plan`).

## Summary

The chain survived the mechanical probe (0 errors on the business spec; the
system and repo specs carry no acceptance-criteria section by design) and
most cross-checks against code. Six findings remain, all in the repo spec's
implementation seams: two real bypasses a literal implementation would ship,
one compliance gate that cannot be implemented as written, one matching
rule left to guesswork, one behaviour change with no acceptance criterion,
and one counting inconsistency. None blocks starting the plan on unaffected
tasks; F1–F4 block the guard-core and validator tasks until amended.

Axis coverage: boundaries — walked (empty/dangling `env -u`, quoted operands,
`openapi:` block boundaries); state transitions — nothing to find (no state
machines in the change); dual modes — walked, covered (probe signal set
aside below); permissions — nothing to find (single author role, no actor
grid); concurrency — nothing to find (no shared mutable state; gates are
read-only).

## Findings

### F1 — hole: quoted checkout operands escape the path-like test

- **Location**: `repos/specialist.md` §2.3 (`checkoutDiscards`).
- **The unnamed case**: `git checkout "src/index.ts"` / `git checkout 'src/index.ts'`.
  The canonical form preserves per-token quoting as written
  [found: `hooks/lib/git-command-core.mjs:241-242`], and the spec says to
  use `shellTokens` but never says to unquote before the flag/operand
  classification — a quoted operand starts with `"` and fails the
  path-like test, so the discard is allowed.
- **Proposed amendment** (repo spec §2.3): unquote every token with the
  existing `unquoteToken` before classification, and reuse the existing
  `shortClusterHas(tokens, "f")` [found: `hooks/lib/git-command-core.mjs`]
  instead of a second cluster test. Add `git checkout "src/index.ts"` to the
  example table as blocked.

### F2 — hole: `consumeEnvHead` behaviour on a dangling `-u` is undefined

- **Location**: `repos/specialist.md` §2.2.
- **The unnamed case**: `env -u git push` (the `-u` takes no name). The
  spec pins repeated consumption of `-i`/`-p`/`-v`, `-u NAME`, assignments
  and `--`, but not what a name-less `-u` consumes.
- **Proposed amendment** (repo spec §2.2): a dangling `-u` consumes the
  remainder of the segment — no invocation results (fail-safe), the same
  direction as an unrecognized shape. Add `env -u git push` → no invocation
  to the example table.

### F3 — contradiction: the validator-presence gate cannot be implemented as written

- **Location**: `system.md` §2.5 vs `repos/specialist.md` §2.8 vs the disk.
- **Both sides**: the system spec gates "every non-exempt prose skill has
  `scripts/check-*.mjs`"; the repo spec defines the gate over "prose skills
  (no `scripts/` at the start of the change)". At runtime there is no
  "start of the change": after the feature, all 23 prose skills have
  `scripts/`. And 20 pre-existing script skills have no `check-*.mjs` at all
  [found: `decision-log` (`decision-check.mjs`), `launch-plan`
  (`launch-check.mjs`), `kb-index` (`kb.mjs`), `dispatch` (`artifacts.mjs`),
  …]. A `check-*.mjs` presence rule over all skills fails 17 innocent
  skills; a prose-only rule is unimplementable.
- **Proposed amendment** (system §2.5 and repo §2.8): a checker is
  `scripts/*check*.mjs` plus a matching `*.test.mjs`. `VALIDATOR_EXEMPTIONS`
  enumerates exactly the skills without one (the 10 prose exemptions plus
  the 20 script skills whose tools are not checkers — 30 entries). The gate
  asserts: every skill has either a checker + test or an index entry, and
  every index entry really lacks a checker (no stale exemptions). This is
  self-auditing and needs no notion of "before".

### F4 — vague: `report-core` heading matching has no normalization rule

- **Location**: `repos/specialist.md` §2.8 (`validateDocument`).
- **The ambiguity**: report-core sections are unnumbered (`## Summary`)
  [found: `skills/code-review/references/report-contract.md:54-58`], while
  spec/plan/brief formats number theirs (`## 1. System view`). The spec pins
  only "heading = `^#{1,6}\s+` line" — whether `## 1. Summary` satisfies a
  required `Summary` is left to the implementer.
- **Proposed amendment** (repo spec §2.8): normalize by stripping a leading
  `NN.` numbering and matching the remaining heading text case-insensitively;
  order is by first occurrence. Pin with tests: numbered and unnumbered
  forms both pass; a heading inside a code fence does not.

### F5 — missed criterion: `env` unwrap changes `secrets-core` visibility, with no AC

- **Location**: system spec §1 (blast radius, decided) / business spec AC2.
- The shared-parser unwrap makes `secrets-core` see `env X=1 git add .env`
  [found: `hooks/lib/secrets-core.mjs:28` consumes `gitInvocations`]. The
  repo spec already pins a test for it (§2.2), but no business criterion
  covers the behaviour, so spec-review has no traceability for it.
- **Proposed criterion** (business spec, new should):
  > Where a `git add` of a sensitive file is wrapped in `env`, secrets-guard
  > shall flag it exactly as the unwrapped form. (should)
  > Verify: command — `node --test hooks/lib/secrets-core.test.mjs` with the
  > `env X=1 git add .env` case → flagged.
- **Status**: proposal only — the business spec is approved; adding the
  criterion needs the owner's approval. The plan may include the test
  regardless (it is already in repo spec §2.2).

### F6 — contradiction (minor): wrapper count

- **Location**: `system.md` §2.5 ("23 per-skill wrappers") vs
  `repos/specialist.md` §2.8 (`qa-api-contract-curator` gets two wrappers,
  `check-openapi.mjs` and `check-report.mjs`).
- **Proposed amendment**: system §2.5 reads "23 skills, 24 wrapper files".

## Verdict

Counts by class: **2 holes / 1 missed criterion / 2 contradictions /
1 vague** — 6 findings total. The chain is ready for `implementation-plan`
except for the tasks named in F1–F4, which wait on the amendments below.

## Next actions

1. Apply F1, F2, F3, F4 and F6 as amendments to `system.md` and
   `repos/specialist.md` (both draft; amendment log entries included).
   Owner: architect, approved by the user in this session.
2. F5: owner decision on adding the should-criterion to the approved
   business spec; the test itself proceeds via repo spec §2.2 either way.
3. Then run `implementation-plan` on the repo spec.

## Set aside

- Probe dual-mode signal ("modes/flags named, no criterion checks both"):
  covered — AC4/AC5 check `mutation-guard: on` against the `off` default,
  AC7 checks `fast` against `soft`, and every must carries a must-not.
- `check-openapi.mjs` `info:` block boundary: already a named review-focus
  item in both specs (§7), owned by `check-openapi.test.mjs`.
- `git checkout --orphan feature/x` blocked by the slash rule: same class as
  the documented `feature/x` false positive, not a new class.
