---
name: qa-nfr-test-writer
description: Generate NFR test code from the qa-nfr-analyst criteria — security tests from the OWASP Top 10 and the WSTG (custom TypeScript/Python scripts, ZAP DAST) and accessibility tests for WCAG 2.2 (axe-core, Pa11y, Lighthouse). Use when security or accessibility test coverage is wanted; hunting exploitable holes in shipped code belongs to bug-hunt, the quality-attribute analysis itself belongs to qa-nfr-analyst.
---

# NFR test writer (security + accessibility)

Transform NFR criteria (from `qa-nfr-analyst`) and application context into
executable test code for the two axes this skill owns — security and
accessibility — plus the tool configurations and the finding reports. Both axes
share one workflow; the domain blocks below carry what differs.

## The shared workflow

1. **Read the NFR analysis** — from `qa-nfr-analyst`; extract the criteria, the
   measurement targets, and the domain baseline.
2. **Map the domain IDs** — align each criterion to WSTG test IDs (security) or
   WCAG success criteria (accessibility).
3. **Generate the test scripts** — TypeScript or Python; the framework
   integrations are in the domain blocks.
4. **Configure the tools** — ZAP policies (security) or axe-core/Pa11y/Lighthouse
   thresholds (accessibility).
5. **Run the scan or the audit** — the user executes; the skill produces the
   report: every finding with severity, evidence, and remediation.

## Security

| ID | Category | Techniques | Tools |
|----|----------|------------|-------|
| **A01** | Broken Access Control | IDOR, privilege escalation, path traversal, CORS | Custom scripts, Playwright |
| **A02** | Cryptographic Failures | TLS, weak hashing, data in transit/rest | Custom scripts, ZAP |
| **A03** | Injection | SQL, NoSQL, OS command, LDAP, XPath, SSTI | Custom scripts, ZAP |
| **A04** | Insecure Design | Business logic flaws, missing controls | Custom scripts |
| **A05** | Security Misconfiguration | Default creds, debug mode, verbose errors, headers | Custom scripts, ZAP |
| **A06** | Vulnerable Components | Dependency scanning, known CVEs | Custom scripts |
| **A07** | Identification/Authentication Failures | Weak passwords, session fixation, credential stuffing | Playwright, custom scripts |
| **A08** | Software/Data Integrity Failures | Unsigned updates, deserialization, CI/CD tampering | Custom scripts |
| **A09** | Security Logging/Monitoring Failures | Missing audit logs, insufficient alerting | Custom scripts |
| **A10** | Server-Side Request Forgery | SSRF to internal services, cloud metadata | Custom scripts |

Tools: OWASP ZAP (DAST — passive/active/API scan, authentication), custom
TypeScript (Supertest/Playwright auth flows), custom Python (httpx/pytest
checks), Playwright (bypass, session, XSS verification).

- WSTG scenario catalog per criterion — `qa-nfr-analyst` `references/owasp-wstg-baseline.md`.
- Scenarios with example code per A01–A10 — `references/owasp-top10.md`.
- ZAP configuration (scan types, auth, policies) — `references/zap-config.md`.
- Payload safety, environment isolation, severity mapping, remediation —
  `references/security-best-practices.md`.

Output: `tests/security/` scripts, `zap-config.yaml` or `.zap/config`, a
vulnerability report (severity, evidence, remediation).

## Accessibility

The WCAG 2.2 levels and the per-criterion checkpoints are owned by
`qa-nfr-analyst` (`references/wcag-checklist.md`); this skill takes the target
level (A/AA/AAA) as an input.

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

Integration: Playwright + @axe-core/playwright, Cypress + cypress-axe,
Jest + jest-axe, Pa11y (CLI + Node API), Lighthouse (CDP).

- Test scenarios per success criterion — `references/wcag-tests.md`.
- Tool integration patterns — `references/axe-core-patterns.md`.
- Automated vs manual mix, screen-reader workflow, CI thresholds —
  `references/accessibility-best-practices.md`.

Output: `tests/accessibility/` or `e2e/a11y/` scripts, audit reports
(JSON/HTML), a WCAG compliance matrix.

## Scope

Can do: generate the scripts and the tool configs from the NFR criteria; map
domain IDs. Requires confirmation: scans against production; new dependencies;
overriding the project's security policy or WCAG target level. Will not do:
execute the scans (user runs them), penetration testing beyond automated
checks, implement fixes in the application code — security fixes are the dev
role's, accessibility remediation likewise.

## Quality checklist

- [ ] Every generated test names its domain IDs (WSTG / WCAG SC / NFR IDs).
- [ ] Payloads are safe (no destructive SQL or commands); ZAP targets staging
      only.
- [ ] axe-core rules/tags aligned with the target WCAG level.
- [ ] No hardcoded credentials or secrets — env vars or fixtures.
- [ ] Each finding carries severity, evidence, and remediation guidance.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| ZAP scan finds nothing | Target unreachable, auth not configured | Verify base URL; configure ZAP authentication |
| Tests fail with 403 | WAF or rate limiting | Use the test env; whitelist the test IP; reduce concurrency |
| False positives in ZAP | Aggressive policy, app-specific behavior | Tune the scan policy; add context/exclusions |
| CSRF test passes incorrectly | SameSite=Lax blocks cross-site POST | Use a same-origin test or disable SameSite in test |
| axe reports nothing but page is inaccessible | Dynamic content, shadow DOM | Wait for content; use `include` for shadow roots |
| False positives (decorative images) | axe flags `alt=""` | Use `aria-hidden="true"` or `role="presentation"` |
| Pa11y timeout | Slow page load, SPA | Increase timeout; wait for network idle |
| Lighthouse score inconsistent | Network variance, animations | Run several times, take the median; disable animations |
