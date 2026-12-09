---
id: qa-pack-optimization
status: approved
---

# Оптимизация QA-пака — дубликаты, размер, описания (0.54.0)

## Context

Пак PR #40 (30 скиллов после волны абстракции 0.53.0) удвоил корпус: 63 скилла, 12.7 тыс. строк
(3562 SKILL.md + 9160 references — 84% всей референсной массы репо). Два скаута в чистой комнате
сняли карту перекрытий. Решения юзера (2026-12-09): три схлопывания пар approved (TC-пара,
вопросы-пара, NFR-райтеры → 63 → 60), бойлерплейт резать хирургически (Trigger Phrases — убрать,
Scope-триаду сжать, чек-листы/Troubleshooting почистить от дублей тела; полный переформат отвергнут).

Факты разведки (цитаты в отчётах скаутов, сессия 2026-12-09):

- Дословные дубли: post-answer последовательность в qa-record-ba-answer:51-57 ↔
  qa-update-ba-open-questions:55-63; WCAG-чекпойнты в wcag-checklist.md:13 ↔ wcag-tests.md:11;
  goal-impact enum расщеплён (deferral-rejected только в qa-failure-triage:70); evidence grading
  переписан в 3 местах с циклом A3/R1→A4→A2; same-root-fork в 3 вариантах; suitable-классы 8 vs 5;
  «Trigger Phrases» ×17 дублируют описания; Scope-триада ×19 по 16-20 строк; p95-пример и
  4-полярная модель критерия втрое (verify-requirements/nfr-analyst/spec-review).
- Рассинхроны указателей: manual-test-designer:3 → test-design, а testcase-from-ui:84 и
  browser-data-collector:12 → qa-playwright-py-writer; test-design:3 заявляет «a test plan from a
  spec» — коллизия с qa-plan-creator:3; verify-requirements:3 знает stand-acceptance, но не
  spec-review; test-reviewer↔review-artifact и verify-requirements↔api-contract-curator без
  перекрёстных ссылок; qa-check-tc:21-25 пересказывает модель sh-traceability без ссылки (нарушение
  правила B6:7-8 «duplicating the model is forbidden»); A4 vs defect-triage — два шкала
  blocking, слово «confirmed» в двух разных шкалах, таксономии корней 4 vs 6 без перекрёстных
  указателей; 7 описаний без негативного пространства; план-creator:3 «ten types» перечисляет 9.
- H1-схемы в паке: «# Skill: x» / «# QA X» / «# Workflow: x» — родной канон «# Title Case».
- qa-nfr-analyst 183 строки (max пака): SLA-шаблон + NFR-doc outline ≈45 строк инлайном.

## Tasks

### Task 1 — Мерж TC-пары → qa-review-tc

- Done: исполнено в волне; см. коммиты 19a7d82…d52b7c3.

- Files: `skills/qa-review-tc/SKILL.md`, `scripts/roles.mjs`, `skills/qa-verify-requirements/SKILL.md`, `skills/qa-test-reviewer/SKILL.md`, `docs/skills.md`, `skills/role-qa/SKILL.md`, `README.md`
- Новый skills/qa-review-tc/SKILL.md: фаза 1 — самопроверка автора (read-only, алгоритм qa-check-tc,
  форки, отчёт 🔴🟡🔵 в чат), фаза 2 — независимое ревье свежим контекстом (алгоритм
  qa-review-artifact: structure/coverage/scenario quality/traceability/contradictions, отчёт,
  reviewer не сохраняет файлы). Трейсабилити-модель — одна строка со ссылкой на sh-traceability
  (фикс C5), не пересказ. Границы: spec-review / code-review / arch-review / qa-test-reviewer.
- qa-test-reviewer: добавить строку-границу «the test-case document review — qa-review-tc».
- qa-verify-requirements: описание и тело — qa-review-artifact → qa-review-tc (+spec-review в границы).
- rm via Bash: skills/qa-check-tc/ skills/qa-review-artifact/ (+ зеркала после --fix).
- roles.mjs: минус qa-check-tc, qa-review-artifact; плюс qa-review-tc.

### Task 2 — Мерж вопросов-пары → qa-requirement-questions

- Done: исполнено в волне; см. коммиты 19a7d82…d52b7c3.

- Files: `skills/qa-requirement-questions/SKILL.md`, `scripts/roles.mjs`, `skills/qa-failure-triage/SKILL.md`, `skills/qa-test-run-triage/SKILL.md`, `skills/qa-analyze-test-run/references/triage-placement.md`, `skills/qa-fail-cluster/SKILL.md`, `skills/qa-fail-cluster/references/card-content.md`, `skills/qa-nfr-analyst/SKILL.md`, `docs/skills.md`, `skills/role-qa/SKILL.md`, `README.md`
- Новый skills/qa-requirement-questions/SKILL.md: жизненный цикл — когда заводить (гейт
  qa-failure-triage, 4 не-случая), файл вопроса (ID C<N>-Q-<nn>, short-to-forward по правилам
  qa-fail-cluster, закрытый вопрос A/B + orphan-набор, proposal, техдетали, frontmatter), реестр,
  кто может отвечать (владелец; dev-lead ≠ канон), протокол ответа (датированный файл, форки,
  карточки ответов), после записи (обязательно): Answer-секция, реестр→Closed, снять
  blocked-on-answer, B-гейт — ОДИН раз (был дословно в обоих источниках).
- Все указатели qa-record-ba-answer / qa-update-ba-open-questions → qa-requirement-questions
  (qa-failure-triage:3+тело, qa-test-run-triage:3+тело, triage-placement.md, qa-fail-cluster + card-content,
  qa-nfr-analyst:12-13, docs/skills.md, role-qa, README).
- rm via Bash: skills/qa-record-ba-answer/ skills/qa-update-ba-open-questions/.
- roles.mjs: минус два, плюс qa-requirement-questions.

### Task 3 — Мерж NFR-райтеров → qa-nfr-test-writer

- Done: исполнено в волне; см. коммиты 19a7d82…d52b7c3.

- Files: `skills/qa-nfr-test-writer/SKILL.md`, `skills/qa-nfr-test-writer/references/owasp-top10.md`, `skills/qa-nfr-test-writer/references/zap-config.md`, `skills/qa-nfr-test-writer/references/security-best-practices.md`, `skills/qa-nfr-test-writer/references/wcag-tests.md`, `skills/qa-nfr-test-writer/references/axe-core-patterns.md`, `skills/qa-nfr-test-writer/references/accessibility-best-practices.md`, `scripts/roles.mjs`, `skills/qa-api-contract-curator/SKILL.md`, `docs/skills.md`, `skills/role-qa/SKILL.md`, `README.md`
- Новый skills/qa-nfr-test-writer/SKILL.md: общий workflow один раз (NFR-анализ → навести
  доменные ID → скрипты → конфиг тулз → аудит), блок security (OWASP-таблица + techniques/tools
  слиты в одну таблицу — третья энумерация категорий уходит; ZAP; указатели owasp-top10/zap-config/
  security-best-practices), блок accessibility (уровни WCAG одной строкой → qa-nfr-analyst;
  tools/integration; категории; указатели wcag-tests/axe-core-patterns/accessibility-best-practices),
  выходы, сжатая Scope, чек-лист доменных строк, обе Troubleshooting-таблицы (доменные, остаются).
- Референсы переносом: security → owasp-top10.md, zap-config.md, security-best-practices.md (rename
  с best-practices.md); accessibility → wcag-tests.md, axe-core-patterns.md, accessibility-best-practices.md.
- qa-api-contract-curator:56-59 «Feeds into» → qa-nfr-test-writer.
- rm via Bash: skills/qa-security-test-writer/ skills/qa-accessibility-test-writer/.
- roles.mjs: минус два, плюс qa-nfr-test-writer.

### Task 4 — Триаж-семья: дедуп правил (O1–O12, C1)

- Done: исполнено в волне; см. коммиты 19a7d82…d52b7c3.

- Files: `skills/qa-test-run-triage/SKILL.md`, `skills/qa-analyze-test-run/references/run-report.md`, `skills/qa-analyze-test-run/references/triage-placement.md`, `skills/qa-failure-triage/SKILL.md`, `skills/qa-fail-cluster/SKILL.md`, `skills/qa-fail-cluster/references/card-content.md`, `skills/qa-flaky-detector/SKILL.md`, `skills/qa-flaky-detector/references/ci-analysis.md`, `skills/defect-triage/SKILL.md`
- qa-test-run-triage → чистый диспетчер: убрать пересказы suitability/классов (→ run-report.md —
  владелец), same-root/mechanical-bucket/prohibitions (→ владельцы), оставить таблицу сущностей,
  порядок размещения, форки-маршруты, запрет «New findings» одной строкой со ссылкой. H1 →
  «# Test run triage».
- run-report.md (владелец suitability/классов/грейдов/карантина): добавить deferral-rejected в enum
  goal-impact (enum 5 значений — канон qa-failure-triage; синхрон в card-content.md).
- qa-failure-triage: убрать переписанный evidence grading (:95-97, :121-124 → делегат :37 уже есть,
  владелец run-report.md); добавить одну строку-границу с defect-triage (их confidence-шкала — про
  воспроизводимость дефекта, эта proof-шкала — про улику вопроса; их классы — очередь, здесь 6
  корней прогона). Указатель qa-record-ba-answer → qa-requirement-questions (Task 2).
- qa-fail-cluster/card-content.md: строка грейда → владелец run-report.md (разорвать цикл
  A3/R1→A4→A2); impact enum + deferral-rejected.
- qa-flaky-detector: ci-analysis.md — per-test формула переименовать («per-test pass share»), снять
  коллизию термина с run-level pass rate; описание + границы (healer, analyze-test-run).
- defect-triage: одна строка-граница (прогонный junit-анализ → qa-analyze-test-run; входящие
  дефекты остаются здесь; шкалы разные намеренно).

### Task 5 — Writers/утилиты: хирургический трим + описания + указатели

- Done: исполнено в волне; см. коммиты 19a7d82…d52b7c3.

- Files: `skills/qa-pytest-writer/SKILL.md`, `skills/qa-playwright-py-writer/SKILL.md`, `skills/qa-visual-regression-writer/SKILL.md`, `skills/qa-data-factory/SKILL.md`, `skills/qa-testcase-from-ui/SKILL.md`, `skills/qa-diagram-generator/SKILL.md`, `skills/qa-environment-checker/SKILL.md`, `skills/qa-browser-data-collector/SKILL.md`, `skills/qa-changelog-analyzer/SKILL.md`, `skills/qa-flaky-detector/SKILL.md`, `skills/qa-plan-creator/SKILL.md`, `skills/qa-bug-ticket-creator/SKILL.md`, `skills/qa-test-healer/SKILL.md`, `skills/qa-manual-test-designer/SKILL.md`, `skills/qa-verify-requirements/SKILL.md`, `skills/qa-nfr-analyst/SKILL.md`, `skills/qa-nfr-analyst/references/nfr-templates.md`, `skills/test-design/SKILL.md`, `skills/qa-fail-cluster/SKILL.md`, `skills/qa-test-reviewer/SKILL.md`
- Секция «## Trigger Phrases» удаляется во всех файлах пака (триггеры несёт description; если
  уникальный триггер не в описании — перенести в описание). Scope-триада → ~5 строк (Can do /
  Will not do + explicit-command). Quality Checklist: убрать строки, дублирующие тело (no-secrets,
  traceability, независимость — канон тела), оставить доменные. Troubleshooting: убрать общие
  строки, оставить доменные. H1 унифицировать: «# Skill: x»/«# Workflow: x» → «# Title case».
- Описания: qa-test-healer — переписать в каноне корпуса + границы (flaky-detector классифицирует,
  healer лечит); негативное пространство добавить: qa-visual-regression-writer (E2E-слой —
  qa-playwright-py-writer), qa-data-factory (per-test фикстуры — райтеры), qa-testcase-from-ui
  (случаи из спек — manual-test-designer; живое приложение — browser-data-collector),
  qa-changelog-analyzer (blast radius — change-impact; stale-список — test-design),
  qa-environment-checker, qa-browser-data-collector (формализация трафика — api-contract-curator),
  qa-api-contract-curator (spec-review), qa-fail-cluster (один отказ — qa-failure-triage).
- Рассинхроны: qa-manual-test-designer:3 «executable automated coverage belongs to test-design» →
  «the cases artifact belongs to test-design; the test code belongs to the qa-*-writer skills»;
  skills/test-design:3 — убрать «or a test plan» (коллизия с qa-plan-creator);
  qa-verify-requirements — указатель на spec-review (4-полярная модель критерия);
  qa-nfr-analyst:36-40 + p95-пример — строка «the four-field model — spec-review»;
  qa-browser-data-collector ↔ qa-api-contract-curator — по строке-границе про трафик;
  qa-pytest-writer — seeding-строка → qa-data-factory.
- qa-nfr-analyst (183 строки): SLA-шаблон и NFR-doc outline → references/nfr-templates.md.
- MCP-дисклеймеры унифицировать на идиому корпуса (pytest:49, playwright:102).

### Task 6 — Референс-дедуп

- Done: исполнено в волне; см. коммиты 19a7d82…d52b7c3.

- Files: `skills/qa-nfr-test-writer/references/wcag-tests.md`, `skills/qa-nfr-test-writer/references/owasp-top10.md`, `skills/qa-playwright-py-writer/references/config.md`, `skills/qa-plan-creator/references/plan-skeleton.md`, `skills/qa-plan-creator/references/plan-types.md`, `skills/qa-nfr-analyst/references/owasp-wstg-baseline.md`, `skills/qa-nfr-analyst/references/nfr-templates.md`
- wcag-tests.md: убрать строки «**Checkpoint:**» (владелец чекпойнтов —
  qa-nfr-analyst/references/wcag-checklist.md, указатель в шапке).
- qa-playwright-py-writer/references/config.md: убрать генерическую pytest-секцию (pytest.ini/
  pyproject) — указатель на qa-pytest-writer/references/config.md; оставить async-mode и
  Playwright-специфику.
- qa-plan-creator: 9 шаблонов → 2 файла: plan-skeleton.md (8 стандартных секций + Gantt-эмбеддинг)
  + plan-types.md (дельты по 10 типам). rm 9 шаблонов via Bash.
- owasp-пара: кросс-указатели (wstg-baseline — каталог критериев NFR; owasp-top10 — сценарии с
  кодом), без мержа.

### Task 7 — Гейт, карточки, каталог

- Done: исполнено в волне; см. коммиты 19a7d82…d52b7c3.

- Files: `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `skills/role-qa/SKILL.md`, `docs/skills.md`, `README.md`
- compliance.mjs: corpus-гейт «Trigger Phrases запрещена в SKILL.md (триггеры несёт description)» —
  regex `^## Trigger Phrases`; тесты на гейт (плюс / минус кейсы).
- role-qa: семьи обновить (Reviewers — qa-review-tc; вопросы — qa-requirement-questions; Writers —
  qa-nfr-test-writer; 27 имён); артефактная строка: run-анализы в runs/, остальные датированные
  QA-отчёты плоско в docs/qa/ (фикс C6).
- docs/skills.md: 30 секций → 27 (три пары слить), Not-for обновить по новым границам.
- README: списки семьи триажа и райтеров обновить.

### Task 8 — Релиз 0.54.0

- Files: (источники → коммит; далее Bash: node scripts/version.mjs set 0.54.0, node scripts/compliance.mjs --fix от чистого дерева, npm test)
- Верификация: grep на 6 старых имён = 0 по skills/ docs/ README.md (после --fix тоже);
  wc -l итогов; compliance «60 skills, 4 roles»; PR → ci-gate → merge → тег v0.54.0 → relink
  кэша → перестройка kb-индекса. A/B по семьям — отдельная волна 2 (вне этого плана).
