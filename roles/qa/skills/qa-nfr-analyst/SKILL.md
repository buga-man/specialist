---
name: qa-nfr-analyst
description: NFR criteria and their executable tests — analyze non-functional requirements per ISO/IEC 25010 into measurable criteria (performance, security, usability, reliability, maintainability, portability, plus WCAG 2.2 and OWASP WSTG baselines), then generate security and accessibility test code and tool configs (OWASP Top 10 scripts, ZAP DAST, axe-core, Pa11y, Lighthouse) from those criteria. Use when non-functional characteristics need testable criteria or security/accessibility coverage is wanted. Hunting exploitable holes in shipped code is bug-hunt.
---

# NFR analyst and test writer (ISO 25010, WCAG, OWASP)

Two modes: **Mode A** turns stakeholder expectations into testable NFR criteria; **Mode B**
turns those criteria into executable security and accessibility tests, tool configs, and
finding reports. Both share one model — every criterion carries four fields (criterion,
measurement method, threshold, environment — `spec-review`'s; "fast" and "reliable" are
wishes, not criteria).

## Mode A — NFR criteria

Analyze and document non-functional requirements per ISO/IEC 25010: transform
stakeholder expectations into testable NFR criteria.

### The project's requirements

Measurable NFR only — do not invent requirements from this skill. Where the project keeps
its NFRs (constraints documents, a glossary, the requirements package), work from those
sources. A gap becomes a question to the requirement owner through `qa-failure-triage`,
with the source citation per `qa-failure-triage`.

### ISO 25010 quality characteristics

| Characteristic | Sub-Characteristics |
|----------------|---------------------|
| **Performance Efficiency** | Time behavior, resource utilization, capacity |
| **Security** | Confidentiality, integrity, non-repudiation, accountability, authenticity |
| **Usability** | Learnability, operability, user error protection, accessibility |
| **Reliability** | Maturity, availability, fault tolerance, recoverability |
| **Maintainability** | Modularity, reusability, analysability, modifiability, testability |
| **Portability** | Adaptability, installability, replaceability |

Full definitions and measurement examples — `references/iso-25010-model.md`.

### Example criteria

| Characteristic | Testable Criterion | Measurement Method |
|----------------|-------------------|--------------------|
| Performance | p95 response time ≤ 500ms | k6/Locust load test |
| Security | No OWASP Top 10 findings | OWASP ZAP scan |
| Usability | WCAG 2.2 AA compliance | axe-core, manual audit |
| Reliability | 99.9% uptime | Monitoring over 30 days |
| Maintainability | Cyclomatic complexity ≤ 10 | SonarQube |
| Portability | Runs on Node 18+ | CI matrix build |

### Accessibility (WCAG 2.2)

The full success-criteria checklist with per-criterion checkpoints —
`references/wcag-checklist.md` (the owner of the checkpoint texts). Levels: A minimum,
AA the common target, AAA specialized contexts. Key checkpoints for criteria work:
1.4.3 contrast, 2.1.1 keyboard, 2.4.7 focus visible, 4.1.2 name-role-value.

### Security (OWASP WSTG)

The baseline scenario catalog — `references/owasp-wstg-baseline.md` (WSTG chapters
4.1–4.11 with the minimum baseline set). The executable scenarios with code —
`references/owasp-top10.md` (Mode B). Baseline coverage for criteria work: injection,
authentication, session management, access control, cryptography, error handling.

### Performance

For SLA definitions — the template in `references/nfr-templates.md` (p50/p95/p99,
throughput, error rate, availability with a measurement window).

### Output

An NFR specification document — the outline and the `NFR-{CHAR}-{nnn}` ID convention in
`references/nfr-templates.md`. Every criterion carries the four fields; every NFR has a
unique ID.

## Mode B — executable NFR tests (security + accessibility)

Transform NFR criteria (from Mode A) and application context into executable test code
for the two axes this mode owns — security and accessibility — plus the tool
configurations and the finding reports. Both axes share one workflow; the domain blocks
below carry what differs.

### The shared workflow

1. **Read the NFR analysis** — from Mode A's NFR specification; extract the criteria,
   the measurement targets, and the domain baseline.
2. **Map the domain IDs** — align each criterion to WSTG test IDs (security) or WCAG
   success criteria (accessibility).
3. **Generate the test scripts** — TypeScript or Python; the framework integrations are
   in the domain blocks.
4. **Configure the tools** — ZAP policies (security) or axe-core/Pa11y/Lighthouse
   thresholds (accessibility).
5. **Run the scan or the audit** — the user executes; the skill produces the report:
   every finding with severity, evidence, and remediation.

### Security

Map each criterion to an OWASP Top 10 (2021) category — A01 Broken Access Control
(IDOR, privilege escalation, path traversal, CORS), A02 Cryptographic Failures (TLS,
weak hashing, data in transit/rest), A03 Injection (SQL, NoSQL, OS command, LDAP,
XPath, SSTI), A04 Insecure Design, A05 Security Misconfiguration, A06 Vulnerable
Components, A07 Authentication Failures, A08 Software/Data Integrity Failures, A09
Security Logging/Monitoring Failures, A10 SSRF (internal services, cloud metadata).
Tools: OWASP ZAP (DAST — passive/active/API scan, authentication), custom TypeScript
(Supertest/Playwright auth flows), custom Python (httpx/pytest checks), Playwright
(bypass, session, XSS verification).

- Scenarios with example code per A01–A10 — `references/owasp-top10.md`.
- WSTG scenario catalog per criterion — `references/owasp-wstg-baseline.md`.
- ZAP configuration (scan types, auth, policies) — `references/zap-config.md`.
- Payload safety, environment isolation, severity mapping, remediation —
  `references/security-best-practices.md`.

Output: `tests/security/` scripts, `zap-config.yaml` or `.zap/config`, a vulnerability
report (severity, evidence, remediation).

### Accessibility

The WCAG 2.2 levels and the per-criterion checkpoints are in
`references/wcag-checklist.md`; this mode takes the target level (A/AA/AAA) as an
input.

| Category | Techniques | Tools |
|----------|------------|-------|
| **ARIA patterns** | Roles, states, properties, live regions | axe-core |
| **Keyboard navigation** | Tab order, focus traps, shortcuts | Playwright/Cypress |
| **Focus management** | Visible focus, focus order, skip links | axe-core, custom |
| **Color contrast** | 4.5:1 (normal), 3:1 (large) | axe-core, Lighthouse |
| **Text alternatives** | Alt text, aria-label, captions | axe-core |
| **Semantic HTML** | Headings, landmarks, lists | axe-core |
| **Form labels** | Labels, error identification, autocomplete | axe-core, custom |
| **Responsive text sizing** | 200% resize, reflow | Lighthouse, custom |
| **Screen reader compatibility** | Name, role, value | axe-core, manual |

Integration: Playwright + @axe-core/playwright, Cypress + cypress-axe, Jest + jest-axe,
Pa11y (CLI + Node API), Lighthouse (CDP).

- Test scenarios per success criterion — `references/wcag-tests.md`.
- Tool integration patterns — `references/axe-core-patterns.md`.
- Automated vs manual mix, screen-reader workflow, CI thresholds —
  `references/accessibility-best-practices.md`.

Output: `tests/accessibility/` or `e2e/a11y/` scripts, audit reports (JSON/HTML), a
WCAG compliance matrix.

### Scope and quality bar

Can do: analyze NFRs from requirements docs, stakeholder input, or code — producing
the specification with testable criteria and SLAs; generate the scripts and tool
configs from those criteria and map domain IDs. Requires confirmation: changing
business-defined SLAs or compliance targets; overriding stakeholder accessibility or
security decisions; scans against production; new dependencies. Will not do: execute
load tests or security scans (the user runs them), penetration testing beyond
automated checks, implement fixes for NFR violations or application code — security
and accessibility remediation are the dev role's.

- [ ] Every generated test names its domain IDs (WSTG / WCAG SC / NFR IDs).
- [ ] Payloads are safe (no destructive SQL or commands); ZAP targets staging only.
- [ ] axe-core rules/tags aligned with the target WCAG level.
- [ ] No hardcoded credentials or secrets — env vars or fixtures.
- [ ] Each finding carries severity, evidence, and remediation guidance.

## References

| Topic | File |
|---|---|
| ISO 25010 definitions and measurement examples | `references/iso-25010-model.md` |
| NFR-doc outline, SLA template, ID convention | `references/nfr-templates.md` |
| WCAG 2.2 success-criteria checklist | `references/wcag-checklist.md` |
| OWASP WSTG baseline scenario catalog | `references/owasp-wstg-baseline.md` |
| OWASP Top 10 scenarios and example code | `references/owasp-top10.md` |
| ZAP configuration | `references/zap-config.md` |
| Security best practices and payload safety | `references/security-best-practices.md` |
| Accessibility test scenarios per criterion | `references/wcag-tests.md` |
| axe-core integration patterns | `references/axe-core-patterns.md` |
| Accessibility automation and manual mix | `references/accessibility-best-practices.md` |
| Checklist templates | `templates/owasp-checklist-template.md`, `templates/wcag-checklist-template.md` |