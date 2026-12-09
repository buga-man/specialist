---
id: unification-abc
status: approved
---

# Унификация «единое целое» — волны A/B/C (0.54.1 → 0.55.0 → 0.56.0)

## Context

После 0.54.0 (60 скиллов, дедуп) предъявлена карта идей унификации; юзер выбрал «Выполни A B и C.
Субагентами, последовательно». Волны исполняются general-purpose субагентами по очереди в этой
ветке; релизы (PR/merge/тег/relink/индекс) — между волнами.

- **A (0.54.1)**: хвост донора `cursor-ide-browser` + три новых гейта (семейные имена в любом
  SKILL.md; таргеты references/; длина описания ≤1024).
- **B (0.55.0)**: карта артефактов в dispatch; карта шкал + мини-глоссарий в role-qa; в CODESTYLE —
  паттерн instance-profile + доктрина форматов/префиксов (§13).
- **C (0.56.0)**: CHANGELOG.md; сжатие mermaid-референсов; A/B wave 2 (§6) по семьям; смерж
  feat/codemap (детерминированный граф, 1067 тестов на ветке от 2026-12-08).

Инварианты: docs/decisions/ (untracked WIP юзера) НЕ трогать; коммиты — источники → --fix от чистого
дерева → тесты; Files-списки в бэктиках (требование spec-gate).

## Wave A (0.54.1)

### Task A1 — Вычистить cursor-ide-browser

- Files: `skills/qa-test-healer/SKILL.md`, `skills/qa-playwright-py-writer/SKILL.md`, `skills/qa-browser-data-collector/references/playwright-mcp-patterns.md`
- SKILL-поверхности: «Playwright MCP (cursor-ide-browser)» → «the Playwright MCP» (healer:43,
  playwright-writer:16). Референс browser-collector (:3, :103, таблица сравнения серверов): колонку
  донор-сервера заменить на нейтральную «an IDE-hosted MCP server» — суть таблицы «адаптируй имена
  инструментов к своему серверу» сохраняется, чужой бренд уходит.

### Task A2 — Гейт «семейные имена существуют»

- Files: `scripts/compliance.mjs`, `scripts/compliance.test.mjs`
- Новая чистая функция (паттерн validateRouter): в любом SKILL.md корпуса бэктикед-токены с
  префиксом `qa-`/`sh-`/`role-` (shape `/^[a-z][a-z0-9-]*$/`) обязаны быть в knownSkills();
  не-семейные токены (pytest, wip, docs) не проверяются. Тесты: попадание (выдуманное qa-*),
  прохождение (настоящее qa-*; несемейные токены свободны).

### Task A3 — Гейт таргетов references/

- Files: `scripts/compliance.mjs`, `scripts/compliance.test.mjs`
- Новая функция: каждый бэктикед путь `references/<file>.md` в SKILL.md скилла обязан существовать
  в `skills/<skill>/references/`. Кросс-скилловые упоминания чужих references (2 легитимных:
  qa-nfr-test-writer → qa-nfr-analyst, наоборот) — разрешить формой «`<skill>` (`references/<file>.md`)»
  либо проверять по всему корпусу; решение — проверять существование файла относительно ЛЮБОГО скилла
  корпуса (глобальный резолвер), dangling = finding. Тесты: dangling ловится, существующие проходят.

### Task A4 — Гейт длины описания ≤1024

- Files: `scripts/compliance.mjs`, `scripts/compliance.test.mjs`
- В descriptionHygieneFindings: description длиннее 1024 символов — finding. Тест ±.

### Task A5 — Релиз 0.54.1

- Files: (Bash: npm test → version.mjs set → --fix → PR → merge → тег v0.54.1 → relink → индекс)

## Wave B (0.55.0)

### Task B1 — Карта артефактов в dispatch — done

- Files: `skills/dispatch/SKILL.md`
- Новая секция после «The relay artifacts»: таблица «Where artifacts live» — path → что → чей скилл:
  `docs/specs/` (спеки, YYYY-MM-DD-<topic>), `docs/plans/` (планы, spec-gate), `docs/qa/` (QA-отчёты
  плоско: gaps/triage), `docs/qa/runs|clusters|questions|questions/answers/` (триаж-семья),
  `docs/tests/` (cases-артефакты), `docs/decisions/` (ADR), `docs/kb/` (находки docs-sanity),
  `.specialist/` (граф задач, untracked). Строка-правило: «конкретику лэйаута спрашивать один раз —
  паттерн instance-profile (codestyle)».

### Task B2 — Карта шкал + мини-глоссарий в role-qa — done

- Files: `skills/role-qa/SKILL.md`
- Компактная секция «Verdict scales and terms»: шкала → владелец → ось (defect-triage confidence
  = воспроизводимость дефекта; qa-analyze-test-run proof grade = улика вопроса; code-review
  blocker/worth fixing/note = код; stand-acceptance PASS/FAIL + evidence = приёмка; qa-review-tc
  🔴🟡🔵 = документ; qa-api-contract-curator Breaking/Non-breaking = контракт; severity
  Critical..Low = отчётные находки). Правило: шкалы не сливаются — каждая про свою ось.
  Мини-глоссарий: canon, prototype, cluster card, run report, cases artifact, TC/AC, quarantine,
  TEST-ID.

### Task B3 — CODESTYLE §13: форматы, префиксы, instance-profile — done

- Files: `CODESTYLE.md`, `docs/plans/2026-12-10-unification-abc.md`
- Дом доктрин — корневой CODESTYLE.md (§11 Writing for agents, §12 Authoring skills уже там);
  skill codestyle — его писец. §13 «Corpus conventions»: (1) два легальных формата скилла —
  нативный прозаический и паковый workflow (Purpose/Workflow/Scope/References); канон = границы
  в описании + размерные гейты, формат не унифицируется насильно; (2) префиксы имён: qa-* =
  семья мердж-пака, sh-* = разделяемые модели, role-* = входы ролей, остальное = нативные;
  (3) паттерн instance-profile: конкретика проекта (лэйауты, трекеры, классы пропусков)
  спрашивается у юзера ОДИН раз при первом заходе и фиксируется в отчёте сессии — никогда
  не пишется в скилл; каноническая формулировка одна.

### Task B4 — Релиз 0.55.0

- Files: (Bash: тесты → бамп → --fix → PR → merge → тег v0.55.0 → relink → индекс)

## Wave C (0.56.0)

### Task C1 — CHANGELOG.md

- Done: `CHANGELOG.md` написан — 39 секций по всем тегам v0.28.0…v0.55.0 (дат из creatordate);
  последние шесть (0.51.0, 0.53.0, 0.53.1, 0.54.0, 0.54.1, 0.55.0) детально по 2–5 буллетов,
  старые 33 — по одной строке из тел мердж-коммитов диапазона.

- Files: `CHANGELOG.md`
- Единая линия релизов: Keep a Changelog формат; детально с 0.51.0 (docs-sanity) по 0.54.x,
  старые версии — конденсированно по тегам git log (0.29…0.50 группами).

### Task C2 — Сжать mermaid-референсы qa-diagram-generator

- Done: 11 файлов → 3: `references/` держит diagram-syntax.md (224 строки — 10 типов + gitGraph/
  block-beta/bpmn в секции Flowchart), diagram-recipes.md (53 строки — таблица потребность→тип +
  6 QA-рецептов), from-screenshot.md (45, указатели на консолидированный файл). 701 → 322 строки.
  SKILL.md (103 строки) — 14 типов ссылаются на два файла; 10 per-type файлов сняты git rm;
  стэйл-указатели поправлены: qa-plan-creator (3 строки → diagram-syntax.md), from-screenshot
  (колонка Reference). Nothing invented — сжато из оригиналов.

- Files: `skills/qa-diagram-generator/SKILL.md`, `skills/qa-diagram-generator/references/diagram-syntax.md`, `skills/qa-diagram-generator/references/diagram-recipes.md`, `skills/qa-diagram-generator/references/from-screenshot.md`
- 11 файлов → 3: diagram-syntax.md (общий синтаксис + отличия по типам, из 10 per-type файлов),
  diagram-recipes.md (встраиваемый сервис: таблица потребность→тип, типовые блоки QA-диаграмм),
  from-screenshot.md (workflow остаётся). SKILL.md: таблица типов ссылается на 2 файла. rm 9
  per-type файлов через Bash; контент переносится сжато, ничего не выдумывается.

### Task C3 — A/B wave 2 (§6, чистая комната)

- Done: same-turn пара 2026-12-09, 4 идентичных входа (flawed TC / NFR-бриф с shell-sink /
  junit-история / трекер с дублем), outputs в temp вне репо; baseline держала изоляцию (0 чтений
  skills, 0 Skill-вызовов — декларировано); with-skill читала только 4 скилла + указанных соседей.
  Вердикты: **sh-tracker — ДИСКРИМИНИРУЕТ СИЛЬНО** (baseline: «создать НОВЫЙ issue» + кросс-линк
  «duplicate candidate» = второй тикет; with-skill: дубль → «read BUG-412 fully → convert create to
  a link», staged create до профиля queue/priority — «never guess», тикет-файл первый, коммент на
  BUG-412 распознан как write вне команды → propose+confirm). **qa-review-tc — умеренно**: находки
  НЕ дискриминируют (baseline нашла те же: ложная AC-2→сценарий маппинга, отсутствие AC-3, vagий
  precondition); дискриминируют форма (двухфазные отчёты) + read-only граница (TC не переписан) +
  ac-no-more-no-fewer как формальный блокер. **qa-nfr-test-writer — умеренно**: payload-safety НЕ
  дискриминирует (baseline тоже canary-grade); дискриминируют ID-трейсабилити (NFR+WSTG/SC на
  каждом имени), WSTG-таблица, исключение shell-sink из ZAP active scan, scope-подтверждение
  зависимостей. **qa-flaky-detector — слабо-умеренно**: 4-паттерн и исключение «всегда падающего»
  воспроизведены baseline (общая компетенция); дискриминирует граница «пороги карантина —
  qa-analyze-test-run» (handoff вместо собственного решения) + шаблон отчёта. skill-hurts: нет ни
  на одной стороне. **FP-лист**: детекционные ассерты (уникальные дефекты, уникальность
  4-паттерна, payload-safety) НЕ дискриминируют — дискриминируют процедурно-граничные: two-phase +
  read-only, ID-трейсабилити + scan-exclusion, threshold-handoff, duplicate-converts-to-link +
  staged create + command-scope.

### Task C4 — Смерж feat/codemap

- Files: `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `skills/change-impact/SKILL.md`, `docs/skills.md`, `README.md`, `package.json`, `plugin.json`, `.claude-plugin/plugin.json`, `.zcode-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `skills/role-qa/SKILL.md`
- Done: интеграция оказалась верификацией, а не мержем — feat/codemap УЖЕ в мейне (PR #41, 844c5c8;
  память «НЕ смёржено» была протухшей), ветка — предок feat/unification-abc, `git merge` → "Already
  up to date". 10 коммитов ветки трогали только skills/change-impact/ (+1915 строк, 9 файлов);
  compliance.mjs и docs/skills.md ветка не трогала — предсказанный стич был вакуумным. Верификация:
  diff change-impact vs ветке пуст; 39 codemap-тестов зелёные; npm test 1082/1082; compliance
  «60 skills, 4 roles»; --fix — нулевой дифф дерева. Семантический слой и arch-review wiring —
  НЕ в этой волне (отдельный план).
- git merge feat/codemap в эту ветку; конфликты (ожидаемы: version-манифесты, compliance.mjs,
  change-impact, docs/skills.md, зеркала) — разрешать git checkout --ours/--theirs + ручной stitch;
  после мержа: npm test, compliance, dogfood-пробы codemap. Семантический слой и arch-review
  wiring — НЕ в этой волне (отдельный план).

### Task C5 — Релиз 0.56.0

- Files: (Bash: тесты → бамп → --fix → PR → merge → тег v0.56.0 → relink → индекс)
