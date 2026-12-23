---
id: writer-role
status: approved
---

# Роль writer (0.60.0) — пятая роль, аналитик становится чистым

## Context

Юзер выделил роль writer («подключается после реализации»): analyst — чистый
(brainstorm + system-analysis + kb-index), writer несёт delivery-report (нов), tc-from-code
(нов), переезд tech-writer + docs-sanity + trace-audit, карточка role-writer. QA-сверка
«репорт ↔ спеки» — расширение spec-review §4 (решено юзером, не новый навык). Релиз
0.60.0 (0.59.0 занята ask-first волной). Инварианты: docs/decisions/ (untracked WIP
юзера) НЕ трогать; коммиты — источники первыми, потом `compliance --fix` от чистого
дерева; Files-списки в бэктиках. Карта правок — из разведки 2026-12-10 (комплаенс и
гейты производны от roles.mjs, ручных мест — конечный список).

## Sources

### Task W1 — Новые скиллы роли

- Files: `skills/delivery-report/SKILL.md`, `skills/tc-from-code/SKILL.md`, `skills/role-writer/SKILL.md`, `skills/delivery-report/references/report-contract.md`
- delivery-report — Report-класс, маркер ядра, `docs/audits/YYYY-MM-DD-delivery-<topic>.md`,
  `id: DELIVERY-<NNN>`, оси change-impact, negative space (change-impact / tech-writer /
  qa-changelog-analyzer / code-review). tc-from-code — строки в чужой артефакт по правилам
  test-design, независимый expected, uncovered → test-analysis. role-writer — карточка по
  скелету role-architect. Зеркало контракта = преамбула + канон verbatim.

### Task W2 — Карта ролей и соседние скиллы

- Files: `scripts/roles.mjs`, `skills/spec-review/SKILL.md`, `skills/role-qa/SKILL.md`, `skills/role-analyst/SKILL.md`, `skills/tech-writer/references/report-contract.md`
- roles.mjs: analyst худеет; writer = [delivery-report, tc-from-code, tech-writer,
  docs-sanity, trace-audit, role-writer] между dev и qa; ROLE_DESCRIPTIONS analyst/writer.
- spec-review §4: delivery-report = именованный источник executor-отчётов, gap-классы §2
  без новой шкалы. role-qa: абзац про аудита delivery-репорта в spec-review §4.
- role-analyst: description и цикл без tech-writer/docs-sanity/trace-audit. tech-writer
  зеркало-заметка: «travels with the analyst role» → writer.

### Task W3 — Роутер, скрипты, комментарии

- Files: `skills/dispatch/SKILL.md`, `scripts/copy-skills.sh`, `hooks/lib/skill-gate-core.mjs`, `hooks/lib/spec-core.mjs`, `scripts/version.mjs`
- dispatch: описание, классификация (writer-буллет), `role-writer` в перечне entry-скиллов
  (validateRouter принудит), `specialist-writer` в плагинах, relay-строки
  (analyst→writer, dev→writer, writer→qa), карта артефактов (docs/audits/ +=
  delivery-report; docs/tests/ += tc-from-code). copy-skills.sh: 3 места с ролями.
  Комментарии-доки в skill-gate-core/spec-core/version.mjs (логика производная).

### Task W4 — Реестры compliance

- Files: `scripts/compliance.mjs`
- REAL_MIRRORS += skills/delivery-report/references/report-contract.md;
  REPORT_CORE_SKILLS += "delivery-report" (по сортировке).

### Task W5 — Манифесты и omp

- Files: `.claude-plugin/marketplace.json`, `package.json`, `omp/commands/role-writer.ts`, `plugin.json`, `.claude-plugin/plugin.json`, `.zcode-plugin/plugin.json`
- marketplace: entry specialist-writer (source ./roles/writer, версия 0.59.0 на момент
  правки) между dev и qa. omp-команда role-writer.ts по шаблону role-qa.ts + строка в
  package.json omp.commands. plugin.json-ы — только version bump на релизе (version.mjs).

### Task W6 — Доки

- Files: `README.md`, `docs/skills.md`, `docs/installation.md`, `docs/hooks.md`
- README: four→five, перечень ролей, якорь/заголовок §Roles, marketplace-комментарий,
  roles/-строка, omp-команды (five→six), role: строка, таблица плагинов (analyst худеет,
  writer-строка), five→six. docs/skills.md: то же + ## delivery-report / ## tc-from-code /
  ## role-writer (parity-гейт), секция role-analyst без tech-writer. installation.md:
  omp-список (шесть команд + починить дрейф /role-architect), heading Roles, four→five,
  five→six. hooks.md: `role: analyst|architect|dev|writer|qa`.

### Task W7 — Тесты

- Files: `hooks/lib/hooks-manifest.test.mjs`, `scripts/check-extensions.test.mjs`, `scripts/roles.test.mjs`, `hooks/lib/skill-gate-core.test.mjs`, `scripts/install-omp-agents.test.mjs`
- hooks-manifest: roles-массив += writer (два места), сообщение five role plugins.
  check-extensions: 15 → 16 (six omp commands). roles.test: roleOf writer-ассерты.
  skill-gate-core.test: кейс пина writer (block чужого, allow своих + role-writer).

## Generated

### Task W8 — --fix и тесты

- Files: (Bash: `node scripts/compliance.mjs --fix` → `roles/writer/`, похудение
  `roles/analyst/`, skill-index, манифесты деревьев; затем `npm test`)

### Task W9 — A/B и дизайн-док

- Files: `docs/writer-role-design.md`
- CODESTYLE §6: clean-room пары delivery-report / tc-from-code / spec-review §4-дельта
  (same-turn baseline), запись — rationale раскола роли + A/B-леджер.

### Task W10 — Релиз 0.60.0

- Files: `CHANGELOG.md`, (Bash: version.mjs set 0.60.0 → compliance --fix → PR → merge →
  тег v0.60.0 → relink)
