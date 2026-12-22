/**
 * validator-exemptions.mjs — the explicit index of skills that carry no structural
 * document checker under `skills/<name>/scripts/check-*.mjs` (with a matching
 * `*.test.mjs`). The compliance presence gate (`validatorPresenceFindings`) requires
 * every skill to have either a checker or an entry here, and every entry here to
 * really lack a checker (no stale exemptions, no duplicates).
 *
 * Keep this list verified against the disk: a new checker removes its entry; a new
 * skill without a checker adds one with its reason.
 */
export const VALIDATOR_EXEMPTIONS = [
  { skill: "arch-prototyping", reason: "the verdict lands in the host spec/decision corpus; the prototype is code" },
  { skill: "business-case", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "change-impact", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "codestyle", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "decision-log", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "dispatch", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "kb-index", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "launch-plan", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "product-discovery", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "product-glossary", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "product-index", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "qa-nfr-analyst", reason: "primary artifact is generated code/config; finding reports reuse the report core" },
  { skill: "qa-test-writer", reason: "primary artifact is test code and fixtures" },
  { skill: "readiness-check", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "requirements-intake", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "research-synthesis", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "role-analyst", reason: "role entry skill: no standalone document artifact" },
  { skill: "role-architect", reason: "role entry skill: no standalone document artifact" },
  { skill: "role-dev", reason: "role entry skill: no standalone document artifact" },
  { skill: "role-qa", reason: "role entry skill: no standalone document artifact" },
  { skill: "role-writer", reason: "role entry skill: no standalone document artifact" },
  { skill: "sh-contracts", reason: "shared model skill: no standalone document artifact" },
  { skill: "sh-traceability", reason: "shared model skill: no standalone document artifact" },
  { skill: "sh-tracker", reason: "shared model skill: no standalone document artifact" },
  { skill: "stakeholder-update", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "system-analysis", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "tech-writer", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "test-analysis", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "test-design", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "trace-audit", reason: "pre-existing tool script, not a document-structure checker" },
  { skill: "value-review", reason: "pre-existing tool script, not a document-structure checker" },
];
