---
name: qa-data-factory
description: Generate realistic test data — fixtures, factory patterns, and faker-based seeds for consistent and reproducible test environments. Use when test data must be produced or refreshed; the per-test fixture patterns inside generated test code belong to the writer skills (qa-pytest-writer, qa-playwright-py-writer).
---

# Test data factory

## Purpose

Generate realistic, consistent, and reproducible test data for automated and manual testing. Supports fixtures (static JSON/YAML), factory patterns (dynamic generation with overrides), faker-based seeds (realistic random data), and builder patterns (fluent API for complex objects). Produces fixtures, factory classes, seed scripts, and data cleanup utilities.

## Data Generation Approaches

| Approach | Use Case | Output |
|----------|----------|--------|
| **Fixtures** | Static, version-controlled data; predictable | JSON, YAML, CSV files |
| **Factory pattern** | Dynamic generation with overrides; per-test customization | Factory classes (TypeScript/Python) |
| **Faker-based seeds** | Realistic but random; locale-aware | Seed scripts, inline generation |
| **Builder pattern** | Complex nested objects; fluent API | Builder classes |

See `references/factory-patterns.md` for implementation details.

## TypeScript Tools

| Tool | Purpose |
|------|---------|
| **@faker-js/faker** | Realistic random data (names, emails, addresses, dates) |
| **fishery** | Factory pattern with sequences and traits |
| **factory.ts** | TypeScript factories with associations |
| **Test data builders** | Fluent API for complex objects |

## Python Tools

| Tool | Purpose |
|------|---------|
| **Faker** | Realistic random data; locale support |
| **factory_boy** | Factory pattern with sequences, subfactories |
| **pytest-factoryboy** | Pytest integration; fixtures from factories |
| **model_bakery** | Django model factories; minimal boilerplate |

See `references/faker-guide.md` for usage patterns.

## Data Types Supported

| Type | Examples | Locale-aware |
|------|----------|--------------|
| **Users** | name, email, username, password hash | Yes (names, formats) |
| **Products** | SKU, title, price, category | Yes (currency, formats) |
| **Orders** | order ID, items, totals, status | Yes (dates, currency) |
| **Addresses** | street, city, postal code, country | Yes |
| **Payment info** | card numbers (test), expiry, CVV | Test card patterns |
| **Dates** | birthdate, created_at, expiry | Yes (formats) |
| **Emails** | valid format, domain | Yes |
| **Names** | first, last, full | Yes (locale-specific) |

## Output Artifacts

1. **Test data fixtures** — Static JSON/YAML/CSV for predictable scenarios
2. **Factory classes** — TypeScript or Python factories with overrides
3. **Seed scripts** — Scripts to populate test DB with faker data
4. **Data cleanup utilities** — Teardown scripts, truncate/reset helpers

## Workflow

1. **Identify data needs** — Entity types, required fields, relationships
2. **Choose approach** — Fixtures vs factory vs faker based on use case
3. **Select tools** — Match project stack (TS/Python, framework)
4. **Generate artifacts** — Fixtures, factories, seed scripts
5. **Add cleanup** — Teardown for isolation between test runs

## Scope

Can do: generate fixtures, factories, seed scripts, cleanup utilities (TS and
Python stacks, faker-based). Requires confirmation: new dependencies; touching
production schemas or migrations; restricted data formats. Will not do: execute
seed scripts or modify databases directly, generate production data or real PII.
The per-test fixture patterns inside generated test code belong to the writer
skills (`qa-pytest-writer`, `qa-playwright-py-writer`) — this skill owns the
data strategy and the seeded factories.

## References

| Topic | File |
|-------|------|
| Factory pattern implementations (TS, Python) | `references/factory-patterns.md` |
| Faker library usage for realistic data | `references/faker-guide.md` |

## Quality Checklist

- [ ] Generated data matches entity schema/contract
- [ ] Locale specified when names/addresses/formats matter
- [ ] No real PII or production-like secrets
- [ ] Fixtures are deterministic; faker seeds use configurable seed for reproducibility
- [ ] Cleanup utilities included for test isolation
- [ ] Factory overrides documented for common scenarios

## Troubleshooting

| Symptom | Likely Cause | Fix |
|---------|--------------|-----|
| Data conflicts between tests | Shared state; no cleanup | Add teardown; use unique IDs/emails per test |
| Unrealistic data | Default faker; wrong locale | Set locale; use appropriate faker providers |
| Factory too verbose | Over-specification | Use sensible defaults; override only when needed |
| Seed non-reproducible | Random seed not set | Use faker.seed(123) or equivalent |
| Schema mismatch | Generated fields don't match API/DB | Align with OpenAPI/DB schema; validate output |
