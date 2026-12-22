---
id: 2026-12-22-skills-consolidation-specialist
children: []
status: approved
last-updated: 2026-12-22
---

# Сокращение набора навыков (уровни 1–3) — implementation plan (specialist)

- Date: 2026-12-22
- Status: approved
- Specs: none — цепочки спеков нет. Источник решений — одобренный владельцем анализ (уровни 1–3); задачи ссылаются на `D-N` из раздела «Решения». Это осознанное отступление от предусловия `implementation-plan` (нужен repo spec): план написан по прямому запросу владельца.
- Repository: `specialist`
- Branch: `feat/skills-consolidation-specialist` — создаётся перед Task 1, одна ветка на весь план; spec-review диффает её от базы.
- Execution: одна задача = один коммит источников + один коммит производных артефактов (правило R). Порядок строгий. Каждая задача исполняется свежим агентом, у которого есть только она и этот план.
- Ambiguity: halt and ask — молчание не вариант.

## Итоговый состав (35 навыков)

| Пакет | Навыки |
|---|---|
| shared (8) | `dispatch`, `bootstrap`, `scouts`, `retro`, `sh-contracts`, `kb-index`, `test-design`, `decision-record` |
| analyst (9) | `discovery`, `intake`, `brainstorm`, `system-analysis`, `readiness-check`, `product-glossary`, `value-review`, `business-reports`, `product-index` |
| architect (5) | `system-thinking`, `arch-prototyping`, `decompositor`, `arch-review`, `api-contracts` |
| dev (6) | `implementation-plan`, `change-impact`, `spec-implementation`, `codestyle`, `root-cause`, `refactor` |
| qa (5) | `spec-review`, `review-code`, `triage`, `test-code`, `qa-nfr-analyst` |
| writer (2) | `delivery-report`, `docs-audit` |

Счётчик по ходу плана: 56 → 57 (T4) → 52 (T8) → 50 (T11) → 49 (T12) → 39 (T26) → 35 (T31). Ролей остаётся пять — это паки видимости, а не рантайм-слой.

## Constraints

1. Node 18+, ноль рантайм-зависимостей, без новых пакетов. `npm test` = `node scripts/test.mjs && node scripts/check-extensions.mjs && node scripts/skill-size.mjs && node scripts/compliance.mjs`. После каждой задачи suite зелёный.
2. Бюджет навыка: SKILL.md ≤ 220 строк и ≤ 13 КБ (`scripts/skill-size.mjs`), относительные ссылки в SKILL.md обязаны разрешаться; гейт проверяет и зеркала в `roles/**`.
3. `roles/**` и `docs/skill-index.md` — производные артефакты. Пересобираются только `node scripts/compliance.mjs --fix`; руками не правятся.
4. Правило R (пересборка): WIP-guard отказывает `--fix` при грязных `skills`, `scripts/roles.mjs`, `package.json`. Поэтому задача коммитит источники, затем запускает `node scripts/compliance.mjs --fix`, затем коммитит `roles/**` и `docs/skill-index.md` вторым коммитом. `--force` — только осознанно, с записью в Decision log.
5. Правило C (состав): любая задача, меняющая набор навыков, в том же коммите правит `scripts/roles.mjs` (карта — источник истины, каждый навык ровно один раз), `.minimax-plugin/plugin.json` (массив `skills`, отсортированный как `Array.prototype.sort()` по именам каталогов), `README.md` (таблица ролей, абзац shared, упоминание каждого навыка), `docs/skills.md` (число в первом H1 + секция `## <skill>`), `docs/installation.md` (предложение «N skills (autoloaded…)», per-role числа в нём же, строка «the other N skills»), а с T8 — ещё и `skills/dispatch/references/map.md`. Если навык назван в списках гейта (`REPORT_CORE_SKILLS`, `REAL_MIRRORS`, `REPORT_CORE_MICRO_REPORTERS`) или в описании роли — правится `scripts/compliance.mjs` (+ `scripts/compliance.test.mjs`) и `.claude-plugin/marketplace.json` вместе с `ROLE_DESCRIPTIONS`.
6. Перед правкой исполнитель выполняет `git grep -n '<удаляемое имя>'` и, если найден файл вне Files, дописывает его в Files. Гейт покажет заметку о правке scope-строки — это ожидаемо.
7. Описания: frontmatter только `name` + `description`, без `: `, длина ≤ `MAX_DESCRIPTION` (сейчас 1024; аудит планирует 512; этот план ставит 300 в T33). Описания переписываются после слияний, не раньше.
8. Правило E (eval): задача, удаляющая навык, переносит его prompts в `scripts/selection-eval.fixture.mjs` на преемника и прогоняет `node scripts/selection-eval.mjs`. top-1 не ниже baseline; при падении — остановка и доклад, фикстуру не подгонять.
9. Слияние двух и более навыков — expand + contract (сначала новый навык при живых источниках, затем удаление источников). Поглощение одного навыка — одна задача.
10. Merge-правило: слитый навык несёт в SKILL.md триггер и артефакт каждого режима; детали режима уходят в `references/<mode>.md`; скрипты и валидаторы переезжают вместе с режимом, импорт общего ядра перенаправляется на владельца; ссылки в других навыках переписываются на новое имя.
11. Зависимость: цепочка `docs/chains/2026-12-21-hardening-audit-findings/` (spec approved, план draft, 23 задачи) меняет `scripts/compliance.mjs`, `hooks/lib/skill-gate-core.mjs`, гейт CHANGELOG, потолок описаний, валидаторы `check-report.mjs` в 23 навыках и `skills/code-review/scripts/report-core.mjs`. Рекомендуемый порядок: сначала закрыть аудит, потом этот план. Если аудит не закрыт — задачи этого плана не начинать; если закрыт — перед каждой задачей перечитывать текущее состояние гейтов.
12. Версию релиза и запись о релизе утверждает владелец. План правит только фактические утверждения (числа и имена навыков), историю прошлых релизов не переписывает.

## Решения

Одобренные владельцем уровни 1–3 — основа плана. Пункты со статусом «требует подтверждения» план не считает решёнными: перед исполнением их подтверждает владелец.

- D-1 [одобрено, имя — предложение плана]: `sh-contracts` — общий (shared) навык дисциплины трассируемости и трекера; `sh-tracker` и `sh-traceability` удаляются.
- D-2 [требует подтверждения]: report-contract — 16 зеркал удаляются, единственным владельцем становится `sh-contracts/references/report-contract.md` (shared), цитаты переписываются в форму владельца. Это дороже, чем выглядело в анализе: зеркала проверяются побайтно (`REAL_MIRRORS`), а `roleReferenceFindings` разрешает цитату чужого reference только если владелец едет в том же плагине — поэтому владелец обязан быть shared.
- D-3 [требует подтверждения]: `decision-record` живёт в shared, а не в analyst или architect.
- D-4 [требует подтверждения]: пять omp-команд `/role-*` и их записи в `package.json` (`omp.commands`) удаляются вместе с ролевыми навыками.
- D-5 [требует подтверждения]: `MAX_DESCRIPTION` = 300 (аудит планирует 512).
- D-6 [одобрено по духу, форма — предложение]: большие семейства строятся как «роутер в SKILL.md + references по режимам».
- D-7 [одобрено]: `lazy` растворяется в `spec-implementation`.
- D-8 [одобрено]: `stand-acceptance` становится режимом `spec-review`.
- D-9 [требует подтверждения]: `qa-api-contract-curator` переезжает в пак архитектора (переезд одобрен) под именем `api-contracts` (переименование предложено: префикс `qa-` в чужом паке врёт).
- D-10 [одобрено]: `test-design` остаётся shared и забирает `test-analysis` + `qa-manual-test-designer`.
- D-11 [требует подтверждения]: правило «всегда → в хуки» не реализуемо в заявленном виде. `rules/specialist-plan-discipline.md` существует и подключено, но только как omp-слой (`rules/` и `prompts/` грузит один omp; на Claude Code и ZCode те же правила работают блокирующими хуками), а mutation-guard не может знать, что пользователь разрешил коммит. Сводится к прозе правила и `CODESTYLE.md` — с обязательной правкой правила в T8: его последний пункт называет команды `/role-*` способом дать согласие на смену роли, а T8 их удаляет.
- D-12 [требует подтверждения]: проверка слияний — `scripts/selection-eval.mjs` (лексический прокси роутера, не семантическая eval) и гейт удалённых имён в `scripts/compliance.mjs`.

## Review focus

- Пин пака после удаления `role-*`: `skill-gate` теряет «входной» навык, который всегда разрешён. Чужой пак обязан по-прежнему блокироваться, а явное согласие пользователя остаётся единственным способом переключиться (T9).
- Смена владельца report-contract (T10): при неверной форме цитаты навык потеряет контракт молча — гейт `roleReferenceFindings` ловит только форму, а не смысл.
- `api-contracts` (T32) — единственная задача плана, где навык меняет пак: проверить, что ни один навык qa-пака не остался зависимым от его CLI (`roleCliFindings`).
- Eval — лексический прокси. Он ловит регрессии роутинга, но не заменяет семантическую проверку; падение top-1 не лечится подгонкой фикстуры.
- CHANGELOG-гейт аудита сравнивает число навыков в верхней записи с деревом — порядок «аудит → этот план» обязателен, иначе гейт и docs sweep будут чинить одно и то же дважды.
- Установка ролевых плагинов после слияний: `roles/**` пересобирается, но `scripts/copy-skills.sh --role` и `scripts/install-minimax.mjs --role` читают производные деревья — проверить на T8 и T31.

## Tasks

### Task 1: selection-eval — фикстура и валидатор роутера
- Source: D-12
- Files: `scripts/selection-eval.mjs`, `scripts/selection-eval.fixture.mjs`, `scripts/selection-eval.test.mjs`
- Do:
  1. Написать чистый валидатор: для каждого prompt фикстуры считается лексическое пересечение с `name` + `description` каждого навыка из `skills/`; вывод — top-1, top-3 и список промахов. CLI печатает строку `selection-eval: <hit>/<total> top-1, <hit3>/<total> top-3` и выходит 1, если top-1 ниже записанного baseline; флаг `--write-baseline` пишет `scripts/selection-eval.baseline.json`. Без baseline-файла валидатор печатает отчёт и выходит 0.
  2. Фикстура: минимум один prompt на каждый из 56 навыков, сформулированный из реальных триггерных фраз его описания (не выдумывать); поле `expect` — имя навыка.
  3. Тест покрывает скоринг, агрегацию и разбор frontmatter.
- Verify: `node --test scripts/selection-eval.test.mjs` → green; `node scripts/selection-eval.mjs` → exit 0 и строка отчёта
- Commit: `test(selection-eval): add the lexical router fixture and validator`
- Done: e033a35

### Task 2: гейт удалённых имён в корпусе
- Source: D-12
- Files: `scripts/compliance.mjs`, `scripts/compliance.test.mjs`
- Do:
  1. Добавить чистую `retiredNameFindings(texts, retired)` и экспорт `RETIRED_SKILL_NAMES = []` (реестр пустой — корпус не меняется). Finding: `<файл>: backticked <name> names a retired skill`.
  2. Подключить в прогон: сканировать `skills/**/SKILL.md` и `skills/**/references/*.md`; покрыть тестом оба исхода — найдено и не найдено.
- Verify: `npm test` → exit 0
- Commit: `feat(compliance): gate retired skill names in the corpus`
- Done: cbd57b7

### Task 3: baseline роутера на 56 навыках
- Source: D-12
- Files: `scripts/selection-eval.baseline.json`
- Do:
  1. Прогнать `node scripts/selection-eval.mjs --write-baseline` на текущем корпусе и закоммитить файл.
  2. Записать фактические top-1/top-3 в раздел «Decision log» этого плана.
- Verify: `node scripts/selection-eval.mjs` → exit 0, строка отчёта совпадает с baseline
- Commit: `chore(selection-eval): record the 56-skill baseline`
- Done: 272aeaf

### Task 4: `sh-contracts` — общий навык трассируемости и трекера
- Source: D-1 · уровень 1
- Files: `skills/sh-contracts/SKILL.md`, `skills/sh-contracts/references/traceability.md`, `skills/sh-contracts/references/tracker.md`, `skills/sh-contracts/references/verdict-scales.md`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `scripts/validator-exemptions.mjs`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `CHANGELOG.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Создать навык: SKILL.md несёт триггер и таблицу двух режимов — `traceability` (модель трассируемости, реестр TEST-ID, связь спека↔код↔тест) и `tracker` (трекер и дисциплина коммитов) — с артефактом каждого; детали режимов в references.
  2. `references/verdict-scales.md` — реестр слов шкал вердиктов (то, что сейчас держит `role-qa`); он переживёт удаление ролевых навыков.
  3. Содержимое `skills/sh-traceability/**` и `skills/sh-tracker/**` перенести в новый навык (ссылки, скрипты, валидаторы) без изменения поведения; источники остаются на диске до T11.
  4. Правило C (новый навык на диске → карта, `plugin.json`, docs parity) и правило R.
- Verify: `npm test` → exit 0; строка compliance: `57 skills`
- Commit: `feat(sh-contracts): add the shared traceability and tracker skill`
- Done: 6e24335 (sources); 1a712bf (derived)

### Task 5: роутер больше не требует ролевых входов
- Source: уровень 1 (роли — паки видимости)
- Files: `scripts/compliance.mjs`, `scripts/compliance.test.mjs`
- Do:
  1. Убрать из `validateRouter` требование «dispatch упоминает `role-<role>` для каждой роли»: роли перестают быть рантайм-сущностями. Проверка «каждый backticked-токен вида `^[a-z][a-z0-9-]*$` (кроме `specialist*`) — известный навык» остаётся.
  2. Обновить тесты: dispatch без `role-*` проходит; неизвестный токен по-прежнему падает.
- Verify: `npm test` → exit 0
- Commit: `refactor(compliance): drop the role-entry requirement from the router check`
- Done: 3d9223e

### Task 6: `dispatch` сжимается до роутера
- Source: уровень 1
- Files: `skills/dispatch/SKILL.md`, `skills/dispatch/references/map.md`, `docs/skills.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Сжать SKILL.md до роутера (цель ≤ 3,5 КБ): классификация задачи → пак и этапный навык, правило переключения пака (только с явного согласия пользователя), одна строка про `scouts`. Всё остальное — в references.
  2. Перенести карту пайплайна в `references/map.md` в текущем виде (имена обновятся в contract-задачах).
  3. Не оставлять в SKILL.md backticked-токенов вида `^[a-z][a-z0-9-]*$`, кроме имён навыков — иначе упадёт `validateRouter`.
- Verify: `npm test` → exit 0; `node -e "const s=require('fs').statSync('skills/dispatch/SKILL.md').size;process.exit(s<=3584?0:1)"` → exit 0
- Commit: `refactor(dispatch): reduce the entry skill to a router`
- Done: 7473c3a (sources); 5e928cc (derived)

### Task 7: инварианты ролей переезжают в этапные навыки и CODESTYLE
- Source: уровень 1
- Files: `skills/**/SKILL.md`, `CODESTYLE.md`
- Do:
  1. Прочитать пять `role-*` SKILL.md; выделить долговечные правила (инварианты пака, слова шкал, границы «чего эта роль не делает») и отбросить персону с вводными.
  2. Каждое правило перенести в навык-владелец (этапный навык пака) либо в `CODESTYLE.md`, если правило общее. Ни одно правило не остаётся только в удаляемом навыке.
  3. Записать в Decision log, куда ушло каждое правило (пять строк).
- Verify: `npm test` → exit 0
- Risk: правило без владельца — критерий приёмки: у каждого правила есть навык-владелец или строка в CODESTYLE.
- Commit: `refactor(roles): move role invariants into stage skills and CODESTYLE`
- Done: ff2526c (sources); adcb333 (derived)

### Task 8: удалить пять ролевых входов и их команды
- Source: уровень 1 · D-4
- Files: `skills/role-analyst/**`, `skills/role-architect/**`, `skills/role-dev/**`, `skills/role-qa/**`, `skills/role-writer/**`, `omp/commands/role-analyst.ts`, `omp/commands/role-architect.ts`, `omp/commands/role-dev.ts`, `omp/commands/role-qa.ts`, `omp/commands/role-writer.ts`, `package.json`, `rules/specialist-plan-discipline.md`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `scripts/check-extensions.test.mjs`, `scripts/install-minimax.test.mjs`, `scripts/validator-exemptions.mjs`, `scripts/selection-eval.test.mjs`, `skills/code-review/references/report-contract.md`, `skills/**/references/report-contract.md`, `skills/dispatch/SKILL.md`, `skills/dispatch/references/map.md`, `skills/dispatch/references/geography.md`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `CHANGELOG.md`, `scripts/selection-eval.fixture.mjs`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Удалить пять каталогов и пять omp-команд; убрать пять записей из `package.json` (`omp.commands`).
  2. Правило C: карта, `plugin.json`, docs parity, карта пайплайна; `RETIRED_SKILL_NAMES` += пять имён; ссылки в других навыках переписать.
  3. Тесты счётчиков: `scripts/check-extensions.test.mjs` — `files.length` 17 → 12 (комментарий «ten extensions + six omp commands + the OpenCode plugin» → «ten extensions + one omp command + the OpenCode plugin»); `scripts/install-minimax.test.mjs` — `>= 56` → `>= 35` с комментарием про консолидированный бандл.
  4. Правило E (prompts ролевых навыков уходят в `dispatch`) и правило R.
  5. Обновить `rules/specialist-plan-discipline.md`: его последний пункт называет команды `/role-*` способом дать согласие на смену роли — после их удаления согласие даётся только словами пользователя в сессии.
- Verify: `npm test` → exit 0; строка compliance: `52 skills`; `node scripts/selection-eval.mjs` → top-1 не ниже baseline
- Revert: вернуть пять каталогов и команд одним `git revert` коммита источников, затем `node scripts/compliance.mjs --fix`.
- Commit: `refactor(roles): remove the role entry skills and their commands`
- Done: 3c1fe5d (sources); 97ca38c (derived)

### Task 9: хуки теряют ролевой вход
- Source: уровень 1
- Files: `hooks/lib/skill-gate-core.mjs`, `hooks/lib/skill-gate-core.test.mjs`, `hooks/lib/skill-gate.test.mjs`, `hooks/lib/plan-context-core.mjs`, `hooks/lib/plan-context-core.test.mjs`
- Do:
  1. В `skill-gate-core.mjs` убрать `ROLE_ENTRY_RE` и ветку «ролевой вход всегда разрешён»; пин пака в `.spec-gate` остаётся границей: навык чужого пака блокируется, пока пользователь не согласится. Обновить шапку файла.
  2. В `plan-context-core.mjs` строка про «role-* entries» заменяется на «свои навыки пака и dispatch».
  3. Тесты: кейсы на ролевой вход переписать; добавить кейс «чужой навык заблокирован без согласия».
- Verify: `npm test` → exit 0
- Commit: `refactor(hooks): drop the role-entry allowance from the skill gate`
- Done: 0f22050

### Task 10: report-contract получает одного владельца
- Source: D-2 · уровень 1
- Files: `skills/sh-contracts/references/report-contract.md`, `skills/**/references/report-contract.md`, `skills/**/SKILL.md`, `skills/**/references/*.md`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Перенести контракт в `skills/sh-contracts/references/report-contract.md`: владелец shared, поэтому цитата легальна в любом паке.
  2. В `scripts/compliance.mjs` убрать 16 записей report-contract из `REAL_MIRRORS` (EARS-зеркало остаётся) и научить `reportCoreStructureFindings` принимать поверхность навыка, которая предписывает четыре секции маркером `Report core: Summary / Findings / Verdict / Next actions.` без собственного файла контракта.
  3. Удалить 16 зеркал; во всех навыках, которые их цитировали, переписать цитату в форму владельца (backticked-имя владельца непосредственно перед путём).
  4. Правило R.
- Blocked by: Task 4
- Risk: высокий. Гейт `roleReferenceFindings` / `reportCoreStructureFindings` и `skills/code-review/scripts/report-core.mjs` меняет аудит (Constraints, п. 11) — задачу не начинать, пока аудит не закрыт.
- Verify: `npm test` → exit 0; `node scripts/compliance.mjs` → exit 0
- Revert: вернуть 16 зеркал и записи `REAL_MIRRORS` одним revert-коммитом, затем `--fix`.
- Commit: `refactor(report-contract): keep one owner in sh-contracts`
- Done: 0501cff (sources); da4e862 (derived)

### Task 11: удалить `sh-tracker` и `sh-traceability`
- Source: D-1 · уровень 1
- Files: `skills/sh-tracker/**`, `skills/sh-traceability/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `scripts/validator-exemptions.mjs`, `scripts/compliance.test.mjs`, `scripts/selection-eval.fixture.mjs`, `scripts/selection-eval.test.mjs`, `hooks/lib/skill-gate-core.test.mjs`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `docs/guides/roles-and-skills.md`, `CHANGELOG.md`, `CODESTYLE.md`, `skills/dispatch/references/map.md`, `skills/sh-contracts/references/tracker.md`, `skills/qa-analyze-test-run/**`, `skills/test-analysis/SKILL.md`, `skills/test-design/references/case-review.md`, `skills/delivery-report/references/as-built-cases.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Удалить оба каталога.
  2. Правило C (абзац shared в README, счётчики, per-role числа, карта пайплайна); `RETIRED_SKILL_NAMES` += два имени; ссылки в навыках переписать на `sh-contracts`.
  3. Правило E (prompts → `sh-contracts`) и правило R.
- Blocked by: Task 4
- Verify: `npm test` → exit 0; строка compliance: `50 skills`; `node scripts/selection-eval.mjs` → top-1 не ниже baseline
- Commit: `refactor(shared): retire sh-tracker and sh-traceability`
- Done: 048a8d0 (sources); 346c36d (derived)

### Task 12: `lazy` растворяется в `spec-implementation`
- Source: D-7 · уровень 1
- Files: `skills/lazy/**`, `skills/spec-implementation/SKILL.md`, `skills/spec-implementation/references/lazy.md`, `skills/refactor/SKILL.md`, `skills/refactor/references/candidates.md`, `skills/refactor/references/execution.md`, `skills/root-cause/SKILL.md`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `scripts/test.test.mjs`, `hooks/lib/skill-gate-core.test.mjs`, `hooks/lib/skill-gate.test.mjs`, `hooks/lib/spec-core.mjs`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `docs/guides/roles-and-skills.md`, `docs/guides/task-flow.md`, `skills/dispatch/references/map.md`, `scripts/selection-eval.fixture.mjs`, `scripts/selection-eval.test.mjs`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Перенести дисциплину минимального изменения в `spec-implementation`: правила и чек-лист — в `references/lazy.md`, в SKILL.md — одна строка триггера.
  2. Удалить каталог `skills/lazy`; убрать из карты (пак dev), `plugin.json`, docs parity, карты пайплайна; в `scripts/compliance.mjs` убрать `lazy` из `REPORT_CORE_MICRO_REPORTERS` (или заменить на `spec-implementation`, если поверхность несёт маркер).
  3. `RETIRED_SKILL_NAMES` += `lazy`; правила E и R.
- Verify: `npm test` → exit 0; строка compliance: `49 skills`; `node scripts/selection-eval.mjs` → top-1 не ниже baseline
- Commit: `refactor(dev): fold lazy into spec-implementation`
- Done: e5397cb (sources); 3ff07fd (derived)

### Task 13: `test-design` получает режимы analysis и manual
- Source: D-10 · уровень 2
- Files: `skills/test-design/SKILL.md`, `skills/test-design/references/analysis.md`, `skills/test-design/references/manual.md`, `skills/test-design/references/**`, `skills/test-design/scripts/**`, `skills/test-design/templates/**`, `scripts/validator-exemptions.mjs`, `roles/**`, `docs/skill-index.md`
- Do:
  1. SKILL.md получает три режима с триггером и артефактом каждого: `analysis` (дыры спеки, пропущенные критерии, оси угловых случаев), `cases` (артефакт кейсов с TEST-ID — существующий режим), `manual` (ручные кейсы, исследовательские чартеры, кейсы по UI-артефактам).
  2. Написать `references/analysis.md` и `references/manual.md` из содержимого `skills/test-analysis/**` и `skills/qa-manual-test-designer/**`; скрипты и валидаторы скопировать в `skills/test-design/scripts/` (источники не трогаются до T14); импорт общего ядра — на владельца.
  3. Держать SKILL.md в бюджете: детали режимов — в references.
- Verify: `node scripts/skill-size.mjs` → clean; `npm test` → exit 0 (состав не менялся, `49 skills`)
- Commit: `feat(test-design): add the analysis and manual modes`
- Done: 7abb325 (sources); 4c3cc29 (derived)

### Task 14: удалить `test-analysis` и `qa-manual-test-designer`
- Source: D-10 · уровень 2
- Files: `skills/test-analysis/**`, `skills/qa-manual-test-designer/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `scripts/test.test.mjs`, `scripts/validator-exemptions.mjs`, `scripts/selection-eval.fixture.mjs`, `scripts/selection-eval.test.mjs`, `hooks/lib/skill-gate-core.mjs`, `hooks/lib/skill-gate-core.test.mjs`, `hooks/lib/skill-gate.test.mjs`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `docs/guides/roles-and-skills.md`, `docs/guides/task-flow.md`, `docs/guides/business-case-and-signoff.md`, `skills/brainstorm/SKILL.md`, `skills/brainstorm/scripts/check-criteria.mjs`, `skills/system-analysis/SKILL.md`, `skills/delivery-report/SKILL.md`, `skills/delivery-report/references/as-built-cases.md`, `skills/qa-api-contract-curator/SKILL.md`, `skills/qa-test-writer/SKILL.md`, `skills/qa-test-writer/references/visual-regression.md`, `skills/stand-acceptance/SKILL.md`, `skills/stand-acceptance/references/environment-readiness.md`, `skills/sh-contracts/references/traceability.md`, `skills/readiness-check/references/business-signoff.md`, `skills/test-design/references/plan-creation.md`, `skills/test-design/references/plan-types.md`, `skills/dispatch/references/map.md`, `skills/dispatch/references/geography.md`, `skills/dispatch/scripts/artifacts.mjs`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Удалить оба каталога.
  2. Правило C; `RETIRED_SKILL_NAMES` += два имени; ссылки в других навыках переписать на `test-design`.
  3. Правила E и R.
- Blocked by: Task 13
- Verify: `npm test` → exit 0; строка compliance: `47 skills`; `node scripts/selection-eval.mjs` → top-1 не ниже baseline
- Commit: `refactor(qa): retire test-analysis and qa-manual-test-designer`
- Done: 6c9f046 (sources); e5def23 (derived)

### Task 15: `test-code` — написание и ремонт автоматизации
- Source: уровень 2
- Files: `skills/test-code/SKILL.md`, `skills/test-code/references/write.md`, `skills/test-code/references/heal.md`, `skills/test-code/scripts/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Создать навык с двумя режимами: `write` (pytest unit/integration, Playwright E2E, фикстуры, параметризация, моки — из `qa-test-writer`) и `heal` (диагностика и точечный ремонт сломанной автоматизации, `test.fixme()` с объяснением — из `qa-test-healer`); у каждого триггер и артефакт.
  2. Детали режимов — в references; скрипты и валидаторы скопировать из источников (они остаются до T16).
  3. Правило C (новый навык на диске) и правило R.
- Verify: `npm test` → exit 0; строка compliance: `48 skills`
- Commit: `feat(test-code): add the test-code skill`
- Done: 81cfb8b (sources); 31e09c1 (derived)

### Task 16: удалить `qa-test-writer` и `qa-test-healer`
- Source: уровень 2
- Files: `skills/qa-test-writer/**`, `skills/qa-test-healer/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `scripts/test.test.mjs`, `scripts/validator-exemptions.mjs`, `scripts/selection-eval.fixture.mjs`, `scripts/selection-eval.test.mjs`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `docs/guides/roles-and-skills.md`, `skills/delivery-report/references/as-built-cases.md`, `skills/stand-acceptance/SKILL.md`, `skills/stand-acceptance/references/environment-readiness.md`, `skills/test-design/references/live-app-collection.md`, `skills/test-design/references/manual.md`, `skills/test-design/references/plan-creation.md`, `skills/test-design/references/plan-types.md`, `skills/dispatch/references/map.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Удалить оба каталога. 2. Правило C; `RETIRED_SKILL_NAMES` += два имени; ссылки переписать на `test-code`. 3. Правила E и R.
- Blocked by: Task 15
- Verify: `npm test` → exit 0; строка compliance: `46 skills`; `node scripts/selection-eval.mjs` → top-1 не ниже baseline
- Commit: `refactor(qa): retire qa-test-writer and qa-test-healer`
- Done: 7a7b9dd (sources); e2482ba (derived)

### Task 17: `triage` — очередь, прогон и один провал
- Source: уровень 2
- Files: `skills/triage/SKILL.md`, `skills/triage/references/queue.md`, `skills/triage/references/run.md`, `skills/triage/references/failure.md`, `skills/triage/scripts/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Создать навык с тремя режимами: `queue` (проверка дефекта по коду на именованной ревизии, дедуп по сценарию, серьёзность, маршрут — из `defect-triage`), `run` (метрики прогона, доля прохождения, кластеры провалов по корню, оценки доказательств — из `qa-analyze-test-run`), `failure` (один провал против требований: требование, ожидание теста, наблюдаемый факт — из `qa-failure-triage`).
  2. Детали режимов — в references; скрипты и валидаторы скопировать из источников.
  3. Правило C и правило R.
- Verify: `npm test` → exit 0; строка compliance: `47 skills`
- Commit: `feat(triage): add the triage skill`
- Done: 3dec253 (sources); de874d0 (derived)

### Task 18: удалить `defect-triage`, `qa-analyze-test-run`, `qa-failure-triage`
- Source: уровень 2
- Files: `skills/defect-triage/**`, `skills/qa-analyze-test-run/**`, `skills/qa-failure-triage/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `scripts/validator-exemptions.mjs`, `scripts/selection-eval.fixture.mjs`, `scripts/selection-eval.test.mjs`, `CODESTYLE.md`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `docs/business-layer.md`, `docs/guides/roles-and-skills.md`, `docs/guides/task-flow.md`, `docs/guides/business-case-and-signoff.md`, `skills/code-review/references/changelog-analysis.md`, `skills/delivery-report/references/as-built-cases.md`, `skills/qa-nfr-analyst/SKILL.md`, `skills/readiness-check/SKILL.md`, `skills/readiness-check/references/business-signoff.md`, `skills/sh-contracts/references/traceability.md`, `skills/sh-contracts/references/tracker.md`, `skills/stand-acceptance/SKILL.md`, `skills/test-code/references/ci-analysis.md`, `skills/test-design/references/analysis.md`, `skills/test-design/references/requirements-verification.md`, `skills/dispatch/references/map.md`, `skills/dispatch/references/geography.md`, `skills/dispatch/scripts/artifacts.mjs`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Удалить три каталога. 2. Правило C; `RETIRED_SKILL_NAMES` += три имени; ссылки переписать на `triage`. 3. Правила E и R.
- Blocked by: Task 17
- Verify: `npm test` → exit 0; строка compliance: `44 skills`; `node scripts/selection-eval.mjs` → top-1 не ниже baseline
- Commit: `refactor(qa): retire the three triage skills`
- Done: 79bd740 (sources); 5e2b9bd (derived)

### Task 19: `review-code` — качество и охота за дефектами
- Source: уровень 2
- Files: `skills/review-code/SKILL.md`, `skills/review-code/references/quality.md`, `skills/review-code/references/hunt.md`, `skills/review-code/scripts/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Создать навык с двумя режимами: `quality` (читаемость, структура, имена, лишняя работа, устаревшее влияние на suite — из `code-review`) и `hunt` (границы, пути ошибок, гонки, утечки, сломанные инварианты, дыры безопасности — из `bug-hunt`); у каждого триггер, артефакт и форма отчёта.
  2. Скопировать `skills/code-review/scripts/report-core.mjs` и валидаторы в новый навык; контракт отчёта уже живёт в `sh-contracts` (T10) — цитировать владельца.
  3. Правило C и правило R.
- Blocked by: Task 10
- Verify: `npm test` → exit 0; строка compliance: `45 skills`
- Commit: `feat(review-code): add the review-code skill`
- Done: 9b6abfb (sources); 13b51f8 (derived)

### Task 20: удалить `code-review` и `bug-hunt`
- Source: уровень 2
- Files: `skills/code-review/**`, `skills/bug-hunt/**`, `skills/**/SKILL.md`, `skills/**/references/*.md`, `skills/**/scripts/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `scripts/validator-exemptions.mjs`, `scripts/selection-eval.fixture.mjs`, `scripts/selection-eval.test.mjs`, `hooks/lib/plan-context-core.mjs`, `hooks/lib/plan-context-core.test.mjs`, `hooks/lib/skill-gate-core.test.mjs`, `hooks/lib/skill-gate.test.mjs`, `CODESTYLE.md`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `docs/guides/**`, `docs/business-layer.md`, `skills/dispatch/references/map.md`, `skills/dispatch/references/geography.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Удалить оба каталога. 2. Правило C; `RETIRED_SKILL_NAMES` += два имени; ссылки (в т.ч. строка про ревью в `plan-context-core.mjs`) переписать на `review-code`. 3. Правила E и R.
- Blocked by: Task 19
- Verify: `npm test` → exit 0; строка compliance: `43 skills`; `node scripts/selection-eval.mjs` → top-1 не ниже baseline
- Commit: `refactor(qa): retire code-review and bug-hunt`
- Done: 8f72e61 (sources); a2a7afa (derived)

### Task 21: `docs-audit` — аудит документации, гигиена корпуса, трассировка
- Source: уровень 2
- Files: `skills/docs-audit/SKILL.md`, `skills/docs-audit/references/audit.md`, `skills/docs-audit/references/sanity.md`, `skills/docs-audit/references/trace.md`, `skills/docs-audit/scripts/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Создать навык с тремя режимами: `audit` (аудит спеки и пользовательское руководство после merge — из `tech-writer`), `sanity` (корпусный прогон с цитатами обеих сторон — из `docs-sanity`), `trace` (сломанные обещания между артефактами — из `trace-audit`).
  2. Детали режимов — в references; скрипты и валидаторы скопировать из источников.
  3. Правило C и правило R.
- Verify: `npm test` → exit 0; строка compliance: `44 skills`
- Commit: `feat(docs-audit): add the docs-audit skill`
- Done: 4c63fb3 (sources); 4704bd7 (derived)

### Task 22: удалить `tech-writer`, `docs-sanity`, `trace-audit`
- Source: уровень 2
- Files: `skills/tech-writer/**`, `skills/docs-sanity/**`, `skills/trace-audit/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `scripts/validator-exemptions.mjs`, `scripts/selection-eval.fixture.mjs`, `scripts/selection-eval.test.mjs`, `hooks/lib/skill-gate-core.test.mjs`, `CODESTYLE.md`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `docs/guides/roles-and-skills.md`, `docs/guides/task-flow.md`, `docs/guides/knowledge-indexes.md`, `docs/review-discipline.md`, `skills/delivery-report/SKILL.md`, `skills/dispatch/references/map.md`, `skills/dispatch/references/geography.md`, `skills/dispatch/scripts/artifacts.mjs`, `skills/kb-index/references/config.md`, `skills/retro/SKILL.md`, `skills/review-code/references/hunt.md`, `skills/review-code/references/report-sections.md`, `skills/sh-contracts/references/report-contract.md`, `skills/spec-review/references/report-sections.md`, `skills/system-thinking/references/spec-format.md`, `skills/system-thinking/scripts/check-contracts.mjs`, `skills/test-design/SKILL.md`, `skills/triage/references/queue.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Удалить три каталога. 2. Правило C; `RETIRED_SKILL_NAMES` += три имени; ссылки переписать на `docs-audit`. 3. Правила E и R.
- Blocked by: Task 21
- Verify: `npm test` → exit 0; строка compliance: `41 skills`; `node scripts/selection-eval.mjs` → top-1 не ниже baseline
- Commit: `refactor(writer): retire the three documentation skills`
- Done: 560a388 (sources); 4576250 (derived)

### Task 23: `intake` — требования и исследование
- Source: уровень 2
- Files: `skills/intake/SKILL.md`, `skills/intake/references/requirements.md`, `skills/intake/references/research.md`, `skills/intake/scripts/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `.claude-plugin/marketplace.json`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Создать навык с двумя режимами: `requirements` (внешний документ → матрица требований с цитатами источника — из `requirements-intake`) и `research` (интервью, опросы, тикеты → синтез с цитатами и карта пути — из `research-synthesis`).
  2. Детали режимов — в references; скрипты скопировать из источников.
  3. Правило C (в т.ч. `ROLE_DESCRIPTIONS` и `marketplace.json`) и правило R.
- Verify: `npm test` → exit 0; строка compliance: `42 skills`
- Commit: `feat(intake): add the intake skill`
- Done: 27313e8 (sources); a551e6b (derived)

### Task 24: удалить `requirements-intake` и `research-synthesis`
- Source: уровень 2
- Files: `skills/requirements-intake/**`, `skills/research-synthesis/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `scripts/validator-exemptions.mjs`, `scripts/selection-eval.fixture.mjs`, `scripts/selection-eval.test.mjs`, `.claude-plugin/marketplace.json`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `docs/business-layer.md`, `docs/guides/analyst-toolkit.md`, `docs/guides/pm-ba-start.md`, `docs/guides/roles-and-skills.md`, `docs/guides/task-flow.md`, `skills/dispatch/references/map.md`, `skills/dispatch/references/geography.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Удалить оба каталога. 2. Правило C (описание роли analyst называет эти навыки — правится вместе с `marketplace.json`); `RETIRED_SKILL_NAMES` += два имени; ссылки переписать на `intake`. 3. Правила E и R.
- Blocked by: Task 23
- Verify: `npm test` → exit 0; строка compliance: `40 skills`; `node scripts/selection-eval.mjs` → top-1 не ниже baseline
- Commit: `refactor(analyst): retire requirements-intake and research-synthesis`
- Done: 4fe4610 (sources); 81c7dad (derived)

### Task 25: `discovery` — бриф и инициативы
- Source: уровень 2
- Files: `skills/discovery/SKILL.md`, `skills/discovery/references/brief.md`, `skills/discovery/references/initiatives.md`, `skills/discovery/scripts/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `.claude-plugin/marketplace.json`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Создать навык с двумя режимами: `brief` (идея проекта без репозитория → `docs/product/brief.md`, docs-only рабочее пространство и передача дальше — из `project-brief`) и `initiatives` (бизнес-цель, метрика или открытый вопрос → ранжированные инициативы и `docs/product/roadmap.md`, режим opportunity-scan — из `product-discovery`).
  2. Детали режимов — в references; скрипты скопировать из источников.
  3. Правило C (в т.ч. описание роли analyst) и правило R.
- Verify: `npm test` → exit 0; строка compliance: `41 skills`
- Commit: `feat(discovery): add the discovery skill`
- Done: 64f5d93 (sources); e488fb8 (derived)

### Task 26: удалить `project-brief` и `product-discovery`
- Source: уровень 2
- Files: `skills/project-brief/**`, `skills/product-discovery/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `scripts/validator-exemptions.mjs`, `scripts/selection-eval.fixture.mjs`, `scripts/selection-eval.test.mjs`, `.claude-plugin/marketplace.json`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `docs/business-layer.md`, `docs/guides/**`, `skills/**/SKILL.md`, `skills/**/references/*.md`, `skills/**/scripts/**`, `skills/dispatch/references/map.md`, `skills/dispatch/references/geography.md`, `skills/dispatch/scripts/artifacts.mjs`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Удалить оба каталога. 2. Правило C; `RETIRED_SKILL_NAMES` += два имени; ссылки переписать на `discovery`. 3. Правила E и R.
- Blocked by: Task 25
- Verify: `npm test` → exit 0; строка compliance: `39 skills`; `node scripts/selection-eval.mjs` → top-1 не ниже baseline
- Commit: `refactor(analyst): retire project-brief and product-discovery`
- Done: 306b958 (sources); 662e5d1 (derived)

### Task 27: `decision-record` — технические и продуктовые решения
- Source: D-3 · уровень 3
- Files: `skills/decision-record/SKILL.md`, `skills/decision-record/references/technical.md`, `skills/decision-record/references/product.md`, `skills/decision-record/scripts/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Создать общий навык с двумя режимами: `technical` (решение, которое переживёт фичу → `docs/decisions/` — из `adr`) и `product` (продуктовое решение с владельцем и датой пересмотра + реестр допущений `docs/product/assumptions.md` — из `decision-log`).
  2. Детали режимов — в references; скрипты скопировать из источников.
  3. Правило C (навык в shared — абзац shared в README, счётчики) и правило R.
- Verify: `npm test` → exit 0; строка compliance: `40 skills`
- Commit: `feat(decision-record): add the shared decision-record skill`
- Done: 0ccec65 (sources); 28d972b (derived)

### Task 28: удалить `adr` и `decision-log`
- Source: D-3 · уровень 3
- Files: `skills/adr/**`, `skills/decision-log/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `scripts/validator-exemptions.mjs`, `scripts/selection-eval.fixture.mjs`, `scripts/selection-eval.test.mjs`, `.claude-plugin/marketplace.json`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `docs/business-layer.md`, `docs/decisions/README.md`, `docs/guides/**`, `skills/**/SKILL.md`, `skills/**/references/*.md`, `skills/dispatch/references/map.md`, `skills/dispatch/references/geography.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Удалить оба каталога. 2. Правило C (описания ролей analyst и architect называют эти навыки); `RETIRED_SKILL_NAMES` += два имени; ссылки переписать на `decision-record`. 3. Правила E и R.
- Blocked by: Task 27
- Verify: `npm test` → exit 0; строка compliance: `38 skills`; `node scripts/selection-eval.mjs` → top-1 не ниже baseline
- Commit: `refactor(shared): retire adr and decision-log`
- Done: 7684ceb (sources); 2c828a4 (derived)

### Task 29: `stand-acceptance` становится режимом `spec-review`
- Source: D-8 · уровень 3
- Files: `skills/stand-acceptance/**`, `skills/spec-review/SKILL.md`, `skills/spec-review/references/stand.md`, `skills/spec-review/scripts/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `hooks/lib/skill-gate-core.test.mjs`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `skills/dispatch/references/map.md`, `scripts/selection-eval.fixture.mjs`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Добавить в `spec-review` режим `stand` (живая приёмка на стенде: критерий → шаг → ожидаемый результат → вердикт владельца) и `references/stand.md`; скрипты скопировать.
  2. Удалить каталог `skills/stand-acceptance`; правило C — включая строку зависимостей в `docs/installation.md` (навык исчезает из таблицы, «the other N skills» пересчитывается); `RETIRED_SKILL_NAMES` += `stand-acceptance`.
  3. Правила E и R.
- Verify: `npm test` → exit 0; строка compliance: `37 skills`; `node scripts/selection-eval.mjs` → top-1 не ниже baseline
- Commit: `refactor(qa): fold stand-acceptance into spec-review`
- Done: b3a51fb (sources); d79135c (derived)

### Task 30: `business-reports` — запуск, деньги, статус
- Source: уровень 3
- Files: `skills/business-reports/SKILL.md`, `skills/business-reports/references/launch.md`, `skills/business-reports/references/case.md`, `skills/business-reports/references/update.md`, `skills/business-reports/scripts/**`, `scripts/roles.mjs`, `scripts/validator-exemptions.mjs`, `CHANGELOG.md`, `scripts/roles.test.mjs`, `.claude-plugin/marketplace.json`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Создать навык с тремя режимами: `launch` (аудитория, коммуникации, доступ, кто измеряет какую метрику и когда, дата value-review, риски с откатом — из `launch-plan`), `case` (выгоды и затраты по периодам, валюта, ставка дисконтирования, payback/NPV/ROI и чувствительность ±20% — из `business-case`), `update` (статус и доказательства → `docs/product/updates/` — из `stakeholder-update`).
  2. Детали режимов — в references; скрипты скопировать из источников.
  3. Правило C (в т.ч. описание роли analyst) и правило R.
- Verify: `npm test` → exit 0; строка compliance: `38 skills`
- Commit: `feat(business-reports): add the business-reports skill`
- Done: 34a287b (sources); dab0e51 (derived)

### Task 31: удалить `launch-plan`, `business-case`, `stakeholder-update`
- Source: уровень 3
- Files: `skills/launch-plan/**`, `skills/business-case/**`, `skills/stakeholder-update/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `.claude-plugin/marketplace.json`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `skills/dispatch/references/map.md`, `scripts/selection-eval.fixture.mjs`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Удалить три каталога. 2. Правило C; `RETIRED_SKILL_NAMES` += три имени; ссылки переписать на `business-reports`. 3. Правила E и R.
- Blocked by: Task 30
- Verify: `npm test` → exit 0; строка compliance: `35 skills`; `node scripts/selection-eval.mjs` → top-1 не ниже baseline
- Commit: `refactor(analyst): retire the three reporting skills`
- Done: 71f753a (sources); 7096a76 (derived)

### Task 32: API-контракты переезжают в пак архитектора
- Source: D-9 · уровень 3
- Files: `skills/qa-api-contract-curator/**`, `skills/api-contracts/SKILL.md`, `skills/api-contracts/references/**`, `skills/api-contracts/scripts/**`, `scripts/roles.mjs`, `scripts/roles.test.mjs`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `.minimax-plugin/plugin.json`, `README.md`, `docs/skills.md`, `docs/installation.md`, `skills/dispatch/references/map.md`, `scripts/selection-eval.fixture.mjs`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Создать `skills/api-contracts/` из содержимого `qa-api-contract-curator` (SKILL.md, references, скрипты), переписав frontmatter и триггер; навык живёт в паке архитектора.
  2. Удалить каталог `skills/qa-api-contract-curator`; правило C; `RETIRED_SKILL_NAMES` += `qa-api-contract-curator`; навыки, звавшие его CLI, перенаправить — чужой CLI легален только внутри пака владельца.
  3. Правила E и R.
- Risk: единственная задача плана, где навык меняет пак. Проверить, что ни один навык qa-пака не остался зависимым от его CLI.
- Verify: `npm test` → exit 0; строка compliance: `35 skills`; `node scripts/selection-eval.mjs` → top-1 не ниже baseline
- Commit: `refactor(architect): move the API contract skill into the architect pack`
- Done: 08b4e6c (sources); 4e1dbed (derived)

### Task 33: описания ≤ 300 символов
- Source: D-5 · уровень 1 (пункт про описания)
- Files: `skills/**/SKILL.md`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `CHANGELOG.md`, `roles/**`, `docs/skill-index.md`
- Do:
  1. Переписать описания всех 35 навыков: «что делает + когда брать», без указателей на соседние навыки, без `: `, длина ≤ 300 символов.
  2. `MAX_DESCRIPTION` в `scripts/compliance.mjs` → 300 (если аудит уже поставил 512 — заменить на 300); тесты гейта обновить.
  3. Правило R (описания зеркалятся в `roles/**`).
- Risk: сжатие описаний бьёт по роутингу — ловит eval; при падении top-1 не подгонять фикстуру, а доложить.
- Verify: `npm test` → exit 0; `node scripts/selection-eval.mjs` → top-1 не ниже baseline
- Commit: `refactor(skills): cap descriptions at 300 chars`
- Done: c5667ea (sources); 27175dd (derived)

### Task 34: полный прогон eval на финальном составе
- Source: D-12
- Files: `scripts/selection-eval.baseline.json`, `scripts/selection-eval.fixture.mjs`
- Do:
  1. Прогнать eval на составе из 35 навыков и записать новый baseline.
  2. Сравнить с baseline из T3: top-1 не ниже; prompts каждого удалённого навыка выиграны его преемником.
  3. Записать числа в Decision log.
- Verify: `node scripts/selection-eval.mjs` → exit 0; `npm test` → exit 0
- Commit: `chore(selection-eval): record the post-consolidation baseline`
- Done: 56/56 top-1, 56/56 top-3 (rates 1.0 / 1.0) on the 35-skill composition — unchanged from the T3 56-skill baseline; every retired skill's fixture prompt is won by its successor (business-reports, spec-review, review-code, triage, docs-audit, intake, discovery, decision-record, api-contracts, test-design, test-code). Baseline file content identical (rates-only schema), so the commit carries the Decision log entry only.

### Task 35: docs sweep по фактическому составу
- Source: уровень 1–3 (docs parity)
- Files: `README.md`, `docs/skills.md`, `docs/installation.md`, `docs/guides/roles-and-skills.md`, `docs/guides/task-flow.md`, `docs/guides/analyst-toolkit.md`, `docs/guides/launch-and-portfolio.md`, `docs/guides/pm-ba-start.md`, `docs/guides/business-case-and-signoff.md`, `docs/business-layer.md`, `docs/not-adopted.md`, `docs/refactor-design.md`, `docs/docs-sanity-design.md`, `docs/kb-index-design.md`, `CODESTYLE.md`, `CHANGELOG.md`
- Do:
  1. Привести к фактическому составу всё, что утверждает о наборе навыков: числа, список shared, per-role числа, имена удалённых навыков, строка «the other N skills».
  2. `CHANGELOG.md`: править только фактические утверждения верхней записи (число навыков, имена). Версию не выбирать, историю прошлых релизов не переписывать. Если верхняя запись уже исправлена аудитом — перепроверить её после консолидации.
  3. Исторические записи (`docs/plans/**`, `docs/chains/**`, прошлые записи CHANGELOG) не трогать.
- Verify: `npm test` → exit 0
- Commit: `docs: align the corpus docs with the consolidated skill set`
- Done: 2793da9 — числа (35/8/9/5/6/2/5), removed-имена переписаны на преемников во всех docs-поверхностях; исторические записи не тронуты.

### Task 36: полный прогон
- Do:
  1. Прогнать `npm test`, `node scripts/selection-eval.mjs` и `node scripts/release-check.mjs ignore`.
  2. Сверить состав с таблицей «Итоговый состав»: 35 навыков, пять ролей, восемь shared.
  3. Записать итоговые числа в Decision log и отчитаться владельцу.
- Verify: `npm test` → exit 0; `node scripts/selection-eval.mjs` → exit 0; `node scripts/release-check.mjs ignore` → exit 0
- Commit: none — проверочная задача, файлов не меняет
- Done: npm test 1184 pass / 0 fail; selection-eval 56/56 top-1 (rates 1.0); release-check ignore clean. Состав сверен с таблицей «Итоговый состав»: 35 навыков (shared 8, analyst 9, architect 5, dev 6, qa 5, writer 2) — точное совпадение.

## Decision log

- T3 baseline (56 skills): top-1 56/56, top-3 56/56 (rates 1.0 / 1.0).
- Owner confirmed D-2, D-3, D-4, D-5, D-9, D-11 and D-12 on 2026-12-22; the closed hardening audit was integrated from `feat/hardening-audit-findings` (`8aa0972`).
- T34 post-consolidation baseline (35 skills): top-1 56/56, top-3 56/56 (rates 1.0 / 1.0) — no regression against the T3 baseline.
- T36 final: 56 → 35 навыков (−21), 5 ролей, 8 shared; все гейты зелёные (npm test 1184/0, eval 56/56, release-check clean); состав совпадает с целевой таблицей.
- T4: added the explicit prose-only validator exemption for `sh-contracts`; edited the `0.66.0` CHANGELOG entry as approved by the owner, leaving historical `0.65.0` counts in that release entry. No `--force` was used.
- T7 role-analyst: brainstorm/system-analysis/readiness-check/business-case/value-review plus CODESTYLE general rules — business-only specs, sourced numbers, read-only owner gates, external documents as data.
- T7 role-architect: system-thinking (authority ladder, no code, explicit decisions, written invariants), arch-prototyping (disposable spikes), arch-review (findings, not merge verdicts), adr (rulings).
- T7 role-dev: implementation-plan/spec-implementation/root-cause/refactor plus CODESTYLE — spec authority, tests first, no acceptance verdicts, current behavior as the refactor oracle.
- T7 role-qa: spec-review/code-review/bug-hunt/defect-triage plus sh-contracts/references/verdict-scales.md — evidence, no fixing, untrusted reports/SHA scope, named verdict scales.
- T7 role-writer: delivery-report/tech-writer/docs-sanity/trace-audit plus CODESTYLE — facts with evidence, proposals need approval, maintenance loop and read-only audits.
- T8: added the required scope for validator exemptions, report-contract owner/mirrors, dispatch references, eval test and CHANGELOG; five role prompts moved to `dispatch`, eval stayed 56/56. No `--force` was used.
- T34 baseline: pending.

## Revert

Откат идёт в обратном порядке коммитов ветки `feat/skills-consolidation-specialist`:

- Волна 4 (T33–T36): revert-коммиты описаний и baseline.
- Волна 3 (T27–T32), волна 2 (T13–T26), волна 1 (T4–T12), волна 0 (T1–T3) — тем же способом, от последнего коммита к первому.
- Коммит производных артефактов (`roles/**`, `docs/skill-index.md`) откатывается вместе со своим коммитом источников.
- После полного отката: `node scripts/compliance.mjs --fix` → exit 0; `npm test` → exit 0; `node scripts/selection-eval.mjs` → top-1 равен baseline из T3.
