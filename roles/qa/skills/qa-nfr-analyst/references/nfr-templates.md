# NFR templates

Two skeletons the NFR analyst fills with the project's measured values — the
SLA definition and the NFR specification document outline.

## SLA definition template

```
Response Time:
  - p50: ≤ {value}ms
  - p95: ≤ {value}ms
  - p99: ≤ {value}ms

Throughput:
  - Requests/second: ≥ {value}
  - Concurrent users: ≥ {value}

Error Rate:
  - Target: ≤ {value}%
  - Under load: ≤ {value}%

Availability:
  - Target: ≥ {value}% (e.g., 99.9%)
  - Measurement window: 30 days rolling
```

## NFR specification document outline

```
1. Introduction
   - Purpose, scope, definitions

2. Quality Requirements by Characteristic
   [NFR-PERF-001] Response Time
   Criterion: API p95 ≤ 500ms
   Measurement: Load test, k6
   Target: 500ms
   Environment: Staging, 100 concurrent users

   [NFR-SEC-001] Injection Resistance
   Criterion: No SQL/NoSQL injection
   Measurement: OWASP ZAP, manual
   Target: Zero findings
   ...

3. Accessibility (WCAG 2.2)
   - Level: AA
   - Checklist: [reference to wcag-checklist.md]

4. Security Baseline (OWASP WSTG)
   - Scenarios: [reference to owasp-wstg-baseline.md]

5. SLA Summary
   - Response time, throughput, availability
```
