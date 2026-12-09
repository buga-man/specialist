---
name: qa-review-autotest-code
description: "Review кода автотестов — читаемость, TC/AC, паттерны qa-playwright-py (практики как у разработки)"
type: prompt
---

# Workflow: review-autotest-code

**Роль:** QA (AT) · **Не отдельная роль Dev** — те же дисциплины, что у разработчика, но объект =
тестовый код в `e2e-tests`.

Источник практик: `DelectoCore_local/documentation/meta/.agent/workflows-local/code-review.md` (адаптация под тесты).

## 1. Вход

Путь/diff теста; связанный `TC-NNN` и SPEC/AC (если есть).

## 2. Проверки

1. **Соответствие TC/AC** — каждый шаг/expect из TC отражён; нет лишних assert «на всякий случай».
2. **Паттерны** — `qa-playwright-py` (POM, локаторы, фикстуры, `ensure_*`, без skip-маски).
3. **Читаемость** — SRP, длина функций, вложенность, DRY, имена `test_*` / page methods.
4. **Маркеры** — `tc_id`, stream markers (`platform` / `dishflow`), smoke при необходимости.
5. **Стабильность** — явные ожидания, без хрупких timeout-хаков без причины.
6. **Принципы/безопасность кода** (SOLID/DRY/KISS/YAGNI, секреты в фикстурах, линтер) —
   `qa-code-quality-review`, полный чек-лист, не дублируется здесь построчно.

## 3. Выход

Отчёт 🔴/🟡/🔵 + итог готов/не готов к merge. Правки кода — только по запросу.
