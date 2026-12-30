---
name: api-contracts
description: Formalize API contracts into OpenAPI from endpoints, swagger, traffic, or interviews — validate completeness, detect breaking changes, and define versioning rules. Use when an API contract must be formalized, validated, or versioned.
---

# API contract curator

## The project's spec process

If the project defines its own spec-authoring workflow, follow it — this skill
produces and validates the OpenAPI artifact and the breaking-change reports; it does
not replace the project's spec process.

## Purpose

Manage and formalize API contracts. Detect breaking changes, generate OpenAPI (OAS) specifications, and produce versioning rules. Transform disparate API information into a single, validated, version-controlled contract.

## Input Sources

| Source | Description | How to Use |
| ------ | ----------- | ---------- |
| **Existing endpoints** | Live API or network traffic capture | Capture requests/responses via HAR, Postman, browser DevTools; infer schema from payloads |
| **Swagger/OpenAPI JSON/YAML** | Existing spec files | Parse, validate, normalize to OpenAPI 3.x, fill gaps |
| **Developer interviews/descriptions** | Natural language API descriptions | Extract endpoints, methods, parameters, responses; formalize into OAS |
| **Codebase analysis** | Express routes, FastAPI endpoints, Spring controllers, etc. | Scan route definitions, decorators, DTOs; derive contract from implementation |

A live-app UI exploration (pages, flows, screenshots) is `test-design`'s manual mode;
this skill formalizes the API traffic only.

## Workflow

1. **Collect endpoint data** — Gather from one or more input sources; merge and deduplicate.
2. **Normalize into OpenAPI 3.x** — Convert all data into a single OpenAPI 3.x specification (YAML preferred).
3. **Validate schema completeness** — Ensure paths, schemas, parameters, and responses are documented; flag gaps (the contract-completeness gate for test design is `test-design`'s Analysis B).
4. **Detect breaking changes** — Compare against previous version (if available); produce breaking change report.
5. **Generate request/response examples** — Add realistic examples for each operation.

## Output

Artifacts:

- **OpenAPI 3.x specification** (YAML) — Single source of truth for the API contract
- **Request/response examples** — Per-operation examples for documentation and testing
- **Versioning rules** — Semantic versioning guidance, deprecation notes

The **breaking change report** runs the report core — the report contract v2
(`sh-contracts`'s `references/report-contract.md`):

Report core: Summary / Findings / Verdict / Next actions.

Run `node scripts/check-report.mjs <report-path>` before handoff (exit 0 clean, 1 findings naming the heading).

Run `node scripts/check-openapi.mjs <openapi.yaml|.json>` on the specification itself — a
structural check of the `openapi` version, the `info` block and `paths` (exit 0 clean,
1 findings, 2 usage/IO). It checks structure only, never the correctness of the
contract's content.

- **Summary** — the contract scope: which versions were compared, the paths and
  schemas covered.
- **Findings** — one row per change: the change type, the affected path/schema, the
  severity class, the migration note.
- **Verdict** — the scale is per change, Breaking / Non-breaking (the Breaking
  Change Detection table): the verdict states the counts of each and whether the
  release ships without a major version bump.
- **Next actions** — the versioning-rule consequences: the bump guidance (major for
  breaking changes, minor for additive ones), the deprecation notes, the owners.

## Breaking Change Detection

| Change Type | Description | Severity |
| ----------- | ----------- | -------- |
| **Removed endpoints** | Path or method no longer exists | Breaking |
| **Changed response schemas** | Added/removed fields, type changes | Breaking or additive |
| **Modified required fields** | New required field in request/response | Breaking |
| **Authentication changes** | New auth requirement, changed scheme | Breaking |
| **Parameter changes** | Removed/renamed path/query/header params | Breaking |
| **Status code changes** | Success/error codes removed or redefined | Breaking |
| **Additive changes** | New optional fields, new endpoints | Non-breaking |

See `references/breaking-changes.md` for catalog and mitigation strategies.

## Feeds into

- **qa-nfr-analyst** — security scenarios against the contract
- **test-code** (write mode) — the API/integration test layer from the contract

## Scope

Can do: generate and merge OpenAPI 3.x from any input source, validate
completeness, detect breaking changes, generate examples, define versioning.
Requires confirmation: overriding stakeholder decisions on versioning. Will not
do: implement API endpoints, deploy or modify live services, make business
decisions about API design.

## Quality Checklist

Before delivering an OpenAPI specification:

- [ ] Request/response examples provided for each operation
- [ ] Error responses defined (4xx, 5xx) where applicable
- [ ] Authentication documented (security schemes, scopes)
- [ ] Versioning strategy defined (info.version, deprecation notes)
- [ ] Breaking change report included when comparing versions

## Troubleshooting

| Symptom | Likely Cause | Fix |
| ------- | ------------ | --- |
| Missing request/response schemas | Source has no examples | Infer from code DTOs, add placeholder schemas, ask for samples |
| Duplicate paths from multiple sources | Same API documented in different formats | Merge by path+method, reconcile differences, prefer most complete |
| Breaking changes false positives | Optional vs required misinterpreted | Verify `required` arrays; additive optional changes are non-breaking |
| Auth not documented | Source lacks auth info | Check codebase for middleware, add `security` at spec or operation level |
| Invalid OpenAPI output | Schema syntax errors | Validate with `openapi-generator validate` or Swagger Editor |
| Incomplete codebase extraction | Framework not recognized | Add framework-specific patterns to extraction logic; fall back to manual |

## References

- `references/openapi-structure.md` — OpenAPI 3.x specification structure with examples
- `references/breaking-changes.md` — Catalog of breaking changes and mitigation strategies
