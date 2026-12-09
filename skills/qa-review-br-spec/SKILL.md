---
name: qa-review-br-spec
description: "QA-ревью BR/SPEC (валидация ТТ/ТЗ) — оркестрирует qa-verify-requirements и добавляет проверку шаблона; акцент на отчёт для владельца требований"
type: prompt
---

# Workflow: review-br-spec

**Роль:** QA как reviewer требований · **Цель:** независимое ревью BR/SPEC = верификация/валидация ТТ/ТЗ
со стороны тестирования (не stakeholder-sign-off и не BA-elicitation).

По сути оркестрирует `qa-verify-requirements` + проверку структуры шаблона
(`.cursor/rules/qa/templates/` или meta templates) + готовность к `qa-generate-tests`.

## Дополнительно к verify

- Достаточны ли сценарии SPEC, чтобы доказать каждый AC?
- Для SPEC-API — полнота контракта (метод, примеры, коды) как основа API-тестов.
- Список «что QA сможет покрыть сейчас» vs «заблокировано дефектом требования».
- Finding → Q в реестр: файл БФТ + `4.X` + конкретные УС (`qa-failure-triage`).

Формат отчёта — как в `qa-review-artifact` (severity/🟡/🔵), но объект = BR/SPEC, не TC.

Не редактировать BR/SPEC без явной просьбы; максимум — предложенный diff в чате.
