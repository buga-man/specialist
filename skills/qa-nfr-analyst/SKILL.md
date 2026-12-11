---
name: qa-nfr-analyst
description: NFR analysis per ISO/IEC 25010 with measurable criteria — performance, security, usability, reliability, maintainability, portability. Use when non-functional quality characteristics need testable criteria; requirements authoring belongs to the analyst role, executable security and accessibility tests belong to qa-nfr-test-writer.
---

# NFR analyst

Analyze and document non-functional requirements per ISO/IEC 25010: transform
stakeholder expectations into testable NFR criteria — each carrying four fields
(criterion, measurement method, threshold, environment — the model is
`spec-review`'s; "fast" and "reliable" are wishes, not criteria).

The NFR spec is a Spec-class document in the report contract v2
(`code-review`, `references/report-contract.md`): its canonical sections stay as
written and map onto the skeleton slots — the first section is the Summary slot,
the lifecycle status lives in the identity, the amendments are the memory tail.

## The project's requirements

Measurable NFR only — do not invent requirements from this skill. Where the
project keeps its NFRs (constraints documents, a glossary, the requirements
package), work from those sources. A gap becomes a question to the requirement
owner through `qa-requirement-questions`, with the source citation per
`qa-failure-triage`.

## ISO 25010 quality characteristics

| Characteristic | Sub-Characteristics |
|----------------|---------------------|
| **Performance Efficiency** | Time behavior, resource utilization, capacity |
| **Security** | Confidentiality, integrity, non-repudiation, accountability, authenticity |
| **Usability** | Learnability, operability, user error protection, accessibility |
| **Reliability** | Maturity, availability, fault tolerance, recoverability |
| **Maintainability** | Modularity, reusability, analysability, modifiability, testability |
| **Portability** | Adaptability, installability, replaceability |

Full definitions and measurement examples — `references/iso-25010-model.md`.

## Example criteria

| Characteristic | Testable Criterion | Measurement Method |
|----------------|-------------------|-------------------|
| Performance | p95 response time ≤ 500ms | k6/Locust load test |
| Security | No OWASP Top 10 findings | OWASP ZAP scan |
| Usability | WCAG 2.2 AA compliance | axe-core, manual audit |
| Reliability | 99.9% uptime | Monitoring over 30 days |
| Maintainability | Cyclomatic complexity ≤ 10 | SonarQube |
| Portability | Runs on Node 18+ | CI matrix build |

## Accessibility (WCAG 2.2)

The full success-criteria checklist with per-criterion checkpoints —
`references/wcag-checklist.md` (the owner of the checkpoint texts). Levels: A
minimum, AA the common target, AAA specialized contexts. Key checkpoints for
criteria work: 1.4.3 contrast, 2.1.1 keyboard, 2.4.7 focus visible, 4.1.2
name-role-value.

## Security (OWASP WSTG)

The baseline scenario catalog — `references/owasp-wstg-baseline.md` (WSTG
chapters 4.1–4.11 with the minimum baseline set). The executable scenarios with
code — `qa-nfr-test-writer` `references/owasp-top10.md`. Baseline coverage for
criteria work: injection, authentication, session management, access control,
cryptography, error handling.

## Performance

For SLA definitions — the template in `references/nfr-templates.md` (p50/p95/
p99, throughput, error rate, availability with a measurement window).

## Output

An NFR specification document — the outline and the `NFR-{CHAR}-{nnn}` ID
convention in `references/nfr-templates.md`. Every criterion carries the four
fields; every NFR has a unique ID.

## Scope

Can do: analyze NFRs from requirements docs, stakeholder input, or code;
produce the specification with testable criteria; define SLAs. Requires
confirmation: changing business-defined SLAs or compliance targets; overriding
stakeholder accessibility/security decisions. Will not do: execute load tests
or security scans (they belong to the writers and the user), implement fixes
for NFR violations. Sequential Thinking MCP is optional for decomposing complex
NFRs — without it, decompose directly; nothing here depends on the MCP.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| Vague NFRs ("fast", "secure") | Stakeholder language | Ask for quantifiable targets; suggest industry benchmarks |
| Conflicting targets | Multiple stakeholders | Decompose; flag for prioritization |
| Missing measurement method | Criterion not testable | Add tool/method (k6, ZAP, axe-core, etc.) |
| WCAG level unclear | Accessibility scope undefined | Default to AA; ask if AAA needed |
| OWASP scope too broad | Full WSTG is large | Use the baseline set; expand per risk assessment |
