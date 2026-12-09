---
id: report-unification
status: approved
---

# Единый скелет отчётов — report contract v2 (0.57.0)

## Context

~35 скиллов пишут отчёты, и секции расходятся: 5 разных схем таблицы findings, вердикты
называются по-разному (`Converged: pass/hunt/walk`, `READY/NOT READY`,
`verdict: pass|fail`, эмодзи-шкалы 🔴🟡🔵), чат-отчёты без фиксированных секций. Канон
`skills/code-review/references/report-contract.md` описывает только общие блоки (кап 50,
дедуп, Re-verified, Recurring, source-kind) — единого скелета секций нет.

Решения юзера (2026-12-09): в унификацию входит **всё, что пишет система** (спеки/планы/ADR —
через сопоставление слотов скелета, без ломки их форматов); **единое ядро секций + доменные
секции**; **шкалы вердиктов остаются доменными** (реестр role-qa жив); **чат-отчёты остаются
в чате**. Прецедент «полный переформат qa-пака отвергнут» (0.54.0) касался тел SKILL.md —
настоящее решение его перекрывает.

Инварианты: `docs/decisions/` (untracked WIP юзера) НЕ трогать; `roles/` не править руками
(регенерируется `compliance --fix`); SKILL.md английские, ≤220 строк/13KB, без `: ` в
описаниях; зеркала — дословно; старые отчёты в `docs/specs/` не мигрировать — контракт v2
управляет новыми отчётами; коммиты — источники первыми, затем `--fix` от чистого дерева.

## Ядро класса Report (контракт v2)

```
## Summary      — BLUF + строка охвата (лексика класса: Not reviewed / Scope / Coverage)
## Findings     — таблица класса (location первой колонкой), кап 50 + overflow, source-kind,
                  no scenario no finding; Re-verified: где живёт реверификация
## Verdict      — именованная шкала из реестра role-qa; Converged: <слово> N где живёт петля;
                  для бесшкальных — терминальное утверждение (implemented / fixed / decided)
## Next actions — маршруты, владельцы, долги
## Set aside    — опционально
Recurring: …    — финальная строка, где класс её несёт
```

Доменные секции в двух зонах: context-zone (между Summary и Findings: change map, threat
sketch, charter), impact-zone (между Verdict и Next actions: stale-impact, Aging, Setup
instructions). Маркер для машинной проверки: `Report core: Summary / Findings / Verdict /
Next actions.` — в SKILL.md каждого Report-класса.

Классы: **R** Report (файл и чат) — ядро; **S** Spec, **P** Plan, **D** Record (ADR, тикеты,
карточки, question-файлы, тест-кейсы) — форматы не меняются, слоты объявляются в контракте;
**G** Generated (CODESTYLE, manual, JSON, Mermaid, тест-код) — вне скелета.

## Tasks

### Task 1 — План-док

- Files: `docs/plans/2026-12-09-report-unification.md`
- Этот документ. Verify: маркеры на месте, status approved.

### Task 2 — Контракт v2 + 3 существующих зеркала

- Files: `skills/code-review/references/report-contract.md`, `skills/bug-hunt/references/report-contract.md`, `skills/arch-review/references/report-contract.md`, `skills/docs-sanity/references/report-contract.md`
- Канон переписан в v2: универсальный скелет (Identity → Summary → Body → Status → Memory),
  классы R/S/P/D/G со слот-маппингом, ядро R с зонами, маркер; существующие блоки (кап, дедуп,
  re-verification, Recurring, source-kind) сохранены дословно где возможно. Зеркала
  перекопированы с их mirror-note наверху.

### Task 3 — Гейты compliance

- Files: `scripts/compliance.mjs`, `scripts/compliance.test.mjs`
- `REAL_MIRRORS` + 8 записей (spec-review, trace-audit, defect-triage, test-analysis, retro,
  tech-writer, qa-analyze-test-run, qa-environment-checker). Новый гейт `reportCoreFindings`:
  реестр R-скиллов, каждый SKILL.md содержит маркер ядра. Тесты: маркер отсутствует — назван;
  стоит — зелёный; REAL_MIRRORS-тест покрывает новые зеркала автоматически.
- Verify: `node scripts/compliance.mjs && node --test scripts/compliance.test.mjs`.

### Task 4 — Доктринальные якоря

- Files: `CODESTYLE.md`, `skills/role-qa/SKILL.md`, `skills/dispatch/SKILL.md`
- CODESTYLE §13: четвёртый буллет — один скелет отчётов (контракт v2), шкалы доменные.
  role-qa: после «scales deliberately stay separate» — секции едины, словарь не сливается,
  `## Verdict` называет свою шкалу. dispatch: `docs/audits/` и `docs/not-adopted.md` в карте
  артефактов (закрытие зазора).

### Task 5 — Волна A: family A, файловые отчётники

- Files: `skills/code-review/SKILL.md`, `skills/bug-hunt/SKILL.md`, `skills/arch-review/SKILL.md`, `skills/spec-review/SKILL.md`, `skills/docs-sanity/SKILL.md`, `skills/trace-audit/SKILL.md`, `skills/defect-triage/SKILL.md`, `skills/test-analysis/SKILL.md`, `skills/retro/SKILL.md`, `skills/tech-writer/SKILL.md` (+ зеркала `references/report-contract.md` у последних пяти)
- Секции отчёта переписаны на ядро (доменные секции в свои зоны), маркер ядра в SKILL.md,
  у spec-review/trace-audit/defect-triage/test-analysis/retro/tech-writer — новое зеркало с
  mirror-note. У code-review/bug-hunt/arch-review/docs-sanity зеркала уже обновлены (Task 2),
  только маркер + правка секций.

### Task 6 — Волна B: qa-отчётники

- Files: `skills/qa-analyze-test-run/SKILL.md`, `skills/qa-environment-checker/SKILL.md`, `skills/qa-review-tc/SKILL.md`, `skills/qa-verify-requirements/SKILL.md`, `skills/qa-test-reviewer/SKILL.md`, `skills/qa-changelog-analyzer/SKILL.md`, `skills/qa-flaky-detector/SKILL.md`, `skills/qa-api-contract-curator/SKILL.md`
- Ядро вместо локальных шаблонов; шкалы не трогать (🔴🟡🔵 = лексика severity-колонки
  Findings, Verdict называет шкалу). qa-analyze-test-run и qa-environment-checker — зеркала +
  маркер; остальные (чат) — маркер. Заодно фикс H1 qa-analyze-test-run (`# Skill: …` →
  Title Case).

### Task 7 — Волна C: чат-отчётники

- Files: `skills/root-cause/SKILL.md`, `skills/stand-acceptance/SKILL.md`, `skills/refactor/SKILL.md`, `skills/spec-implementation/SKILL.md`, `skills/lazy/SKILL.md`, `skills/bootstrap/SKILL.md`, `skills/scouts/SKILL.md`
- Маркер ядра + компактная секция про формат чат-отчёта (файлы не заводим). Verdict-слот у
  бесшкальных — терминальное утверждение.

### Task 8 — Волна D: D/P/S-указатели

- Files: `skills/qa-fail-cluster/SKILL.md`, `skills/qa-failure-triage/SKILL.md`, `skills/qa-requirement-questions/SKILL.md`, `skills/qa-plan-creator/SKILL.md`, `skills/qa-bug-ticket-creator/SKILL.md`, `skills/qa-manual-test-designer/SKILL.md`, `skills/qa-testcase-from-ui/SKILL.md`, `skills/qa-nfr-analyst/SKILL.md`
- По одной строке «какой класс, какие слоты» с указанием контракта рядом; зеркал у D-классов
  нет (правило зеркал — только файловые отчётники).

### Task 9 — docs-паритет + полный тест

- Files: `docs/skills.md`, `README.md`
- Секции затронутых скиллов и строки про форматы отчётов синхронизированы.
- Verify: `npm test` (включая зеркала, маркер-гейт, паритет, размеры).

### Task 10 — A/B-пилот (CODESTYLE §6)

- Files: (Bash: 2 чисто-комнатных прогона субагентами)
- qa-test-reviewer и root-cause: отчёт по обновлённому SKILL.md содержит 4 секции ядра в
  порядке; baseline по старому тексту — нет; skill-hurts-чек (шкала 🔴🟡🔵 жива в таблице
  review-tc-класса).

### Task 11 — Релиз 0.57.0

- Files: (Bash: version.mjs set → --fix от чистого дерева → CHANGELOG → PR)
- Мерж/тег/relink ZCode — по слову юзера.
