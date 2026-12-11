# Ревью плагина specialist — отчёт для исполнителя

- id: `2026-12-11-plugin-review`
- date: 2026-12-11
- status: open — 25 находок (4 blocker, 16 worth fixing, 5 note)
- baseline: `main` @ `66fc642`, v0.62.0, рабочее дерево чистое
- scope: весь плагин — `skills/` (64 скилла), `hooks/lib/` (62 файла), `extensions/` (10), `plugins/opencode/`, `omp/commands/`, манифесты, `scripts/`, `.github/workflows/ci.yml`
- гейты на baseline: `npm test` → exit 0 (node --test + check-extensions + skill-size + compliance)
- читатель: исполнитель — агент или разработчик, который будет чинить

Шкала: `blocker` / `worth fixing` / `note` (словарь code-review). Столбец «Проверено» в карточках: **запуск** — подтверждено запуском кода или git в этом репозитории; **чтение** — подтверждено чтением исходника или файла; **проход** — пришло из параллельного прохода и лично не перепроверялось.

## Summary

Плагин архитектурно здоров: ядра хуков покрыты тестами (23 тест-файла / 4809 строк против 39 файлов / 4009 строк реализации), адаптеры тонкие, версия совпадает во всех манифестах, `npm test` зелёный. Дефекты сосредоточены в двух местах: граница секретов пропускает реальную утечку (F-01, F-02), а парсеры контракта при нераспознанном входе открывают гейт вместо блокировки (F-03) — и в ролевых плагинах, которые не самодостаточны (F-09, F-10).

Not reviewed: поведение на живых хостах (pi, oh-my-pi, OpenCode, Codex) — SDK недоступны, выводы по TS-слою статические.

## Область, метод и измерения

Метод: четыре параллельных прохода по слоям (хуки; хостовые адаптеры; упаковка, скрипты и CI; корпус скиллов) плюс собственная верификация выводов запуском ядер и git. TS-слой прочитан целиком вручную.

| Метрика | Значение |
|---|---|
| Скиллы | 64; SKILL.md — 8021 строка, 455 КБ |
| `references/` в скиллах | 93 файла, 453 КБ |
| Скрипты скиллов | 47 файлов, 16 273 строки |
| Триггерная поверхность (описания) | 29,7 КБ в каждой сессии полного бандла; qa — 16,1 КБ, analyst — 5,7 КБ |
| `hooks/lib/` | 39 файлов / 4009 строк реализации; 23 теста / 4809 строк |
| TS-слой | 17 файлов / 1087 строк; тестов — 0 |
| `roles/` | 247 из 601 отслеживаемых файлов (41%); 232 побайтово идентичны источнику, расхождений 0; 22 тест-файла дублируют `skills/` |
| `docs/` | 38 файлов, 705 КБ |

## Findings

| Location | ID | Severity | Находка |
|---|---|---|---|
| `hooks/lib/secrets-core.mjs:40` | F-01 | blocker | Шаблон legacy-ключа OpenAI мёртв: `sk-None-` не встречается в реальном ключе |
| `hooks/lib/secrets-core.mjs:357` | F-02 | blocker | `git push <ref>` сканирует `@{upstream}..HEAD`, а не публикуемый ref |
| `hooks/lib/spec-core.mjs:84` | F-03 | blocker | Декорированный маркер `- **Files:**` молча открывает spec-gate |
| `.gitignore:4` | F-04 | blocker | Пустая строка при CRLF игнорирует любой новый каталог на Windows |
| `hooks/lib/mutation-guard-core.mjs:101-115` | F-05 | worth fixing | Обход `core.hooksPath` не ловится при valueless-глобале |
| `hooks/lib/secrets-core.mjs:315-339` | F-06 | worth fixing | `git add -p/-u/-i` блокируется неотслеживаемым `.env` |
| `hooks/lib/spec-core.mjs:226-236` | F-07 | worth fixing | Заметки edit-guard срабатывают на контекстные строки патча |
| `hooks/lib/spec-core.mjs:444-455` | F-08 | note | Относительный путь с `..` внутри не считается выходом за проект |
| `skills/*/SKILL.md` (20 файлов) | F-09 | worth fixing | 28 висячих ссылок на `references/report-contract.md` в ролевых плагинах |
| `skills/docs-sanity/SKILL.md:25-27` | F-10 | worth fixing | Два скилла вызывают CLI из другой роли |
| `scripts/roles.mjs:206-220` | F-11 | worth fixing | CLI молчит при другом регистре пути; `copy-skills.sh` копирует ноль скиллов |
| `scripts/version.mjs:67-77` | F-12 | worth fixing | Бамп версии не атомарен; понижение не проверяется |
| `scripts/compliance.mjs:802` | F-13 | worth fixing | WIP-guard смотрит только на `skills/` |
| `.claude-plugin/marketplace.json` | F-14 | worth fixing | Маркетплейс вне гейтов; описания 4 из 5 ролей разошлись с картой |
| `extensions/`, `plugins/opencode/`, `omp/commands/` | F-15 | worth fixing | 17 файлов TS без единого теста |
| `README.md:284`, `docs/skills.md:1`, `docs/installation.md:51` | F-16 | worth fixing | Таблицы ролей, счётчики скиллов и таблицы хуков разошлись с деревом |
| `.github/workflows/ci.yml` | F-17 | worth fixing | Один OS и один Node; нет сверки тега с версией |
| `CHANGELOG.md:5` | F-18 | note | У `[0.62.0]` нет даты, хотя тег существует |
| `skills/product-index/SKILL.md:13-28` | F-19 | note | Команды перечислены без вызова; шапка скрипта устарела |
| `skills/*/scripts/*.mjs` (6 файлов) | F-20 | worth fixing | `console.log` вместо `Buffer.from`; коды выхода вне карты §5 |
| `skills/codestyle/scripts/codestyle.mjs` и др. | F-21 | note | Три скрипта без тестов при полном покрытии соседей |
| `skills/spec-review/SKILL.md` и др. | F-22 | worth fixing | Три скилла у порога бюджета 220 строк / 13 КБ |
| `skills/test-analysis/SKILL.md:3` и др. | F-23 | worth fixing | Четыре пары скиллов со сталкивающимися триггерами; шаг размещения дублируется |
| `roles/` (247 файлов) | F-24 | worth fixing | Зеркала удваивают прогон тестов; утечка слушателей `exit` |
| `extensions/git-watch.ts:41-52` | F-25 | note | Возвращается только первый сигнал; детекция omp продублирована |

### F-01 · blocker · live code — мёртвый шаблон legacy-ключа OpenAI

- Где: `hooks/lib/secrets-core.mjs:40`; тест `hooks/lib/secrets-core.test.mjs:441`.
- Триггер: коммит или пуш файла с настоящим legacy-ключом OpenAI (`sk-` + 48 символов).
- Влияние: весь формат ключей провайдера проходит границу секретов без проверки; тест закрепляет мёртвый литерал `sk-None-...`, поэтому регрессия не видна.
- Проверено: **запуск** — `scanDiff()` на ключе `sk-` + 48 символов вернул `[]`.
- Фикс: заменить шаблон на реальный формат, не задев `sk-ant-` и `sk-proj-` (у них свои шаблоны); поправить сэмпл в тесте.
- Приёмка: `node --test hooks/lib/secrets-core.test.mjs` зелёный; добавлен негативный тест (короткий `sk-abc` не должен быть definite).

### F-02 · blocker · live code — `git push <ref>` сканирует не тот диапазон

- Где: `hooks/lib/secrets-core.mjs:351-372` (ключевая строка `:357`).
- Триггер: `git push origin feature` из ветки `main`; `git push --force origin HEAD:refs/heads/other`; `git push --all`.
- Влияние: гейд выполняет `git diff @{upstream}..HEAD -U0` и смотрит исходящие коммиты текущей ветки, а не публикуемой. Секрет в `feature` уезжает на сервер. `docs/hooks.md` описывает сканирование как «the outgoing diff».
- Проверено: **чтение** — аргументы пуша используются только для имени удалённого (`:368`); запасной путь включается лишь при провале upstream-диффа.
- Фикс: выводить диапазон из публикуемого ref (`<remote>/<ref>..<ref>` либо `git log -p <ref> --not --remotes=<remote>`), оставляя текущее поведение только когда ref не назван.
- Приёмка: тест с инжектированным `run` — на `git push origin feature` запрашивается диапазон, включающий `feature`, и секрет в нём даёт блок; `node --test hooks/lib/secrets-core.test.mjs`.

### F-03 · blocker · live code — spec-gate молча открывается на декорированном маркере

- Где: `hooks/lib/spec-core.mjs:84` (`FILES_MARKER_RE`), `:378` (проверка пункта), `:461-470` (`decide`).
- Триггер: план с задачей `- **Files:** \`src/a.ts\`` (жирный маркер) и правка любого файла вне `src/a.ts`.
- Влияние: маркер не распознаётся, `openFiles` пуст, `unparsedFiles` остаётся `false` — и `decide()` разрешает любой файл. Это ровно то «тихое открытие», которое контракт запрещает для строки без backticked-путей.
- Проверено: **запуск** — на плане с одной открытой задачей `activePlanInfo` дал `{"open":true,"files":[],"unparsed":false}`, `decide(...)` → `allow` (для обычного `- Files:` — `block`).
- Фикс: снимать markdown-выделение перед проверкой маркера, чтобы нераспознанная строка попадала в ветку «непарсится → блокировать».
- Приёмка: тесты на `- **Files:**`, `- *Files:*`, `- __Files:__` — scope распознаётся либо гейт блокирует с объяснением формата; `node --test hooks/lib/spec-core.test.mjs`.

### F-04 · blocker · live code — `.gitignore` игнорирует новые каталоги на Windows

- Где: `.gitignore:4` (пустая строка), `.gitattributes` (LF закреплён только для `*.sh`).
- Триггер: любой новый каталог в рабочей копии с CRLF — `skills/new-skill/`, `newdir/`, `docs2/`.
- Влияние: git читает пустую CRLF-строку как пустой шаблон и игнорирует каталог целиком. Инструкция «как добавить скилл» (`README.md:331`) на таком чекауте не сработает, а WIP-guard (`scripts/compliance.mjs:802`) не увидит изменений. На Linux-чекауте поведения нет — дефект платформенный и CI его не ловит.
- Проверено: **запуск** — `git check-ignore -v -- skills/new-skill/` → `.gitignore:4:`; рабочая копия 167 байт против 156 в blob (`git cat-file -s HEAD:.gitignore`).
- Фикс: добавить `.gitignore text eol=lf` в `.gitattributes` (или убрать пустую строку).
- Приёмка: на свежем Windows-чекауте `git check-ignore -v -- probe-dir/` завершается кодом 1 (не игнорируется), `node_modules/` по-прежнему игнорируется.

### F-05 · worth fixing · live code — обход `core.hooksPath` ловится не всегда

- Где: `hooks/lib/mutation-guard-core.mjs:101-115`, вызов `:171`.
- Триггер: `git --no-pager -c core.hooksPath=/x commit`; то же с `git -p`, `git --git-dir=/x`.
- Влияние: самый эффективный обход — смещённый каталог хуков глушит secrets-guard, vuln-guard и suite-gate разом — не блокируется, хотя форма без лишнего глобала блокируется. Гейт опт-ин (`mutation-guard: on` в `.spec-gate`), поэтому радиус меньше, но дефект реальный.
- Проверено: **запуск** — `decideMutation("git --no-pager -c core.hooksPath=/x commit")` → `null`, без `--no-pager` → `block`.
- Фикс: обходить глобальные опции через `parseGitSegment` из `git-command-core.mjs` вместо строгого шага по парам.
- Приёмка: тесты на три формы выше дают `block`; `git --no-pager log` и `git -c user.name=x commit` остаются `null`; `node --test hooks/lib/mutation-guard-core.test.mjs`.

### F-06 · worth fixing · live code — `git add -p` блокируется чужим файлом

- Где: `hooks/lib/secrets-core.mjs:207-219` (`addPaths`), `:315-339` (ветка `add`).
- Триггер: в репозитории лежит неотслеживаемый `.env`; агент выполняет `git add -p`, `git add -i` или `git add --update`.
- Влияние: `addPaths` отбрасывает опции, список путей пуст, и команда считается массовой — гейд читает `git status --untracked-files=all` и блокирует файл, который эта форма никогда не стейджит. Подсказка про `.secrets-allow` — неверный рычаг.
- Проверено: **чтение** — ветка «нет явных путей» сводится к `git status --porcelain --untracked-files=all`.
- Фикс: для tracked-only форм (`-u`, `-p`, `-i`) учитывать только изменённые отслеживаемые записи; неотслеживаемые оставить массовым формам (`.`, `-A`, каталог, wildcard).
- Приёмка: тест с неотслеживаемым `.env`: `git add -p` → `null`, `git add .` → блок; `node --test hooks/lib/secrets-core.test.mjs`.

### F-07 · worth fixing · live code — заметки edit-guard на контекстных строках

- Где: `hooks/lib/spec-core.mjs:226-236`.
- Триггер: `apply_patch` по `docs/plans/p.md`, где ` - Files: \`src/a.ts\`` присутствует как неизменённая строка контекста.
- Влияние: `scopeLine` начинается с `\s*`, поэтому строка контекста совпадает; агент получает «откатите правку» про изменение, которого не было. Комментарий на `:226-229` утверждает обратное.
- Проверено: **чтение** — регулярное выражение и `filesLine` (снимает только `+`/`-`, не пробел контекста).
- Фикс: снимать маркер диффа и пробел контекста перед проверкой либо рассматривать только `+`/`-` строки патча.
- Приёмка: тест — патч с `- Files:` в контексте не даёт заметки, та же строка с `+` даёт; `node --test hooks/lib/spec-core.test.mjs`.

### F-08 · note · live code — относительный путь с `..` не считается выходом за проект

- Где: `hooks/lib/spec-core.mjs:444-455`.
- Триггер: `decide({ projectDir: "C:/p", filePath: "src/../../etc/x.ts", mode: "hard" })`.
- Влияние: путь трактуется как внутренний (проверяется `startsWith("..")`), тогда как тот же файл по абсолютному пути считается внешним и разрешается. Fail-closed, поэтому только лишний блок.
- Проверено: **чтение** — `rel` для относительного пути не нормализуется.
- Фикс: нормализовать относительный путь относительно `projectDir` перед проверкой.
- Приёмка: тест — обе формы дают `allow`; `node --test hooks/lib/spec-core.test.mjs`.

### F-09 · worth fixing · live code — 28 висячих ссылок в ролевых плагинах

- Где: `skills/root-cause/SKILL.md:119-121`, `skills/refactor/SKILL.md:107`, `skills/spec-implementation/SKILL.md:164`, `skills/bootstrap/SKILL.md:85`, `skills/scouts/SKILL.md:106`, `skills/role-qa/SKILL.md:81`, `skills/stand-acceptance/SKILL.md:26` и 13 скиллов `qa-*`.
- Триггер: агент в ролевом плагине открывает `references/report-contract.md` по указанию скилла.
- Влияние: файл есть у 13 скиллов, а ссылаются на него 20 других, причём путь записан относительно ссылающегося скилла. В `specialist-dev` копия есть только у `retro`. `bootstrap` и `scouts` висят во всех пяти плагинах.
- Проверено: **запуск** — пересчёт по `roles/*/skills/*`: analyst 2, architect 2, dev 5, qa 17, writer 2, всего 28; гейт `scripts/compliance.mjs` это пропускает, потому что резолвит имя файла по всему корпусу.
- Фикс: резолвить `references/<file>.md` внутри дерева каждого ролевого плагина; для `bootstrap` и `scouts` — обязательно.
- Приёмка: `node scripts/compliance.mjs` краснеет на текущем состоянии и зеленеет после фикса; `node scripts/compliance.mjs --fix` не меняет дерево.

### F-10 · worth fixing · live code — скиллы вызывают CLI из другой роли

- Где: `skills/docs-sanity/SKILL.md:25-27` (требует `skills/kb-index/scripts/kb.mjs`, роль analyst); `skills/tc-from-code/SKILL.md:57-61` (требует `cases.mjs` из `test-design`, роль qa).
- Триггер: работа в `specialist-writer` — этап 1 docs-sanity («запусти аудит и графовые запросы до чтения чего-либо») и шаг валидации tc-from-code.
- Влияние: в ролевом плагине этих CLI нет, шаг невыполним; в `specialist-qa` обратная половина той же проблемы.
- Проверено: **запуск** — `node scripts/roles.mjs writer` не содержит `kb-index`; `node scripts/roles.mjs analyst` содержит `product-index`, которого нет в таблицах документации.
- Фикс: либо перенести зависимые скиллы в роли, владеющие CLI, либо документировать вызов через `<skill-dir>` и добавить гейт на наличие команды в дереве роли.
- Приёмка: гейт ловит ссылку на отсутствующий в роли CLI; `node scripts/compliance.mjs` зелёный.

### F-11 · worth fixing · live code — `roles.mjs` молчит при другом регистре пути

- Где: `scripts/roles.mjs:206-220`; `scripts/copy-skills.sh:60-66, 97`.
- Триггер: `node SCRIPTS/roles.mjs qa` или запуск `copy-skills.sh` из каталога с другим регистром.
- Влияние: CLI-блок пропускается (сравнение `process.argv[1].endsWith("scripts/roles.mjs")` регистрозависимо) — 0 строк и exit 0. `copy-skills.sh` считает ошибкой только ненулевой код, поэтому установка «только скиллы роли» копирует ноль файлов и рапортует об успехе.
- Проверено: **запуск** — `node SCRIPTS/roles.mjs qa` → 0 строк, exit 0; `node scripts/roles.mjs qa` → 39 строк.
- Фикс: определять CLI через `pathToFileURL(process.argv[1]).href === import.meta.url`; в `copy-skills.sh` считать пустой список ролей ошибкой.
- Приёмка: `node SCRIPTS/roles.mjs qa` печатает 39 строк; неизвестная роль → exit 2; `copy-skills.sh --role qa` падает на пустом списке.

### F-12 · worth fixing · live code — бамп версии не атомарен

- Где: `scripts/version.mjs:67-77`.
- Триггер: один манифест разошёлся с `package.json` (например `plugin.json` правили руками).
- Влияние: скрипт пишет файлы по мере обхода и только потом сообщает о находке — дерево остаётся наполовину обновлённым, а тест версий падает с непрозрачным расхождением. Понижение версии проходит молча.
- Проверено: **чтение** — `writeFileSync` внутри цикла до проверки `findings`.
- Фикс: сначала вычислить все перезаписи, писать только если ни один манифест не потерял старую версию; отклонять `target <= current`.
- Приёмка: `node scripts/version.test.mjs` покрывает дрейф и понижение; на копии дерева прогон с дрейфом не меняет ни одного файла.

### F-13 · worth fixing · live code — WIP-guard смотрит только на `skills/`

- Где: `scripts/compliance.mjs:802` (`git status --porcelain -- skills`), `:817-825`.
- Триггер: правка `scripts/roles.mjs` или `package.json` без коммита, затем `node scripts/compliance.mjs --fix`.
- Влияние: `roles/**` и `docs/skill-index.md` пересобираются из незакоммиченного источника — ровно тот сценарий «зелёное локально, дрейф на свежем клоне», ради которого guard существует.
- Проверено: **чтение** — `dirtySkillFiles` ограничен каталогом `skills`.
- Фикс: `git status --porcelain -- skills scripts/roles.mjs package.json`.
- Приёмка: `--fix` при грязном `roles.mjs` отказывает с объяснением; при чистом дереве работает как раньше.

### F-14 · worth fixing · live code — маркетплейс вне гейтов и уже разошёлся

- Где: `.claude-plugin/marketplace.json:16, 25, 34, 43` против `scripts/roles.mjs:97-125` (`ROLE_DESCRIPTIONS`).
- Триггер: добавление шестой роли либо ручная правка описания.
- Влияние: описания 4 из 5 ролей в маркетплейсе отличаются от карты (совпадает только qa), а новая роль получит `roles/<role>/`, запись в `docs/skill-index.md` и зелёные гейты — но `/plugin install` её не найдёт. Ни один гейт не открывает `marketplace.json`; `hooks/lib/hooks-manifest.test.mjs:274-302` сверяет только версии.
- Проверено: **чтение** — тексты `ROLE_DESCRIPTIONS` и записей маркетплейса.
- Фикс: гейт в `compliance.mjs` — список плагинов равен `roleNames()` + бандл, каждый `source` существует, `description === ROLE_DESCRIPTIONS[role]`; описания генерировать из карты.
- Приёмка: `node scripts/compliance.mjs` краснеет на текущем состоянии и зеленеет после синхронизации.

### F-15 · worth fixing · live code — TS-слой без тестов

- Где: `extensions/*.ts` (10 файлов, 623 строки), `plugins/opencode/index.ts` (308), `omp/commands/*.ts` (6 файлов, 156).
- Триггер: любая правка разводки — fuse у kb-gate, latch у plan-context, детекция omp, форма блокировки.
- Влияние: `scripts/check-extensions.mjs` проверяет только импорты и баланс скобок; единственное упоминание в тестах — `existsSync` в `hooks/lib/hooks-manifest.test.mjs:200`. Ошибка разводки отключает гейд на хосте молча.
- Проверено: **чтение** — все 17 файлов прочитаны; поиск по `*.test.mjs` не нашёл ни одной ссылки на `extensions/` или `omp/commands`.
- Фикс: вынести чистые части разводки (host-detect, fuse/latch) в функции рядом с ядрами и покрыть тестами.
- Приёмка: `npm test` включает новые тесты; `node scripts/check-extensions.mjs` зелёный.

### F-16 · worth fixing · live code — документация разошлась с деревом

- Где: `README.md:284, 288, 296`; `docs/skills.md:1, 62-67`; `docs/installation.md:51, 60-65`; `docs/hooks.md:15-31, 57-79`; `hooks/README.md:17`.
- Триггер: установка ролевого плагина по документации либо проверка «всё ли встало».
- Влияние: таблицы ролей не упоминают `product-index` и 25 скиллов `qa-*`, «four shared ones» против шести в `ROLE_MAP.shared`, заголовок `docs/skills.md` говорит «thirty-two» при 64 скиллах, `docs/installation.md` — «24/26 skills» и Stop-хуки без `product-gate`. В таблицах хуков `product-gate` отсутствует (раздел про него есть на `:133`); `hooks/README.md` говорит «five hosts», `docs/hooks.md` — «six hosts».
- Проверено: **чтение** — все перечисленные файлы и вывод `node scripts/roles.mjs <role>`.
- Фикс: генерировать таблицы из `pluginSkills(role)`, `skills/` и `hooks/hooks.json` либо сверять их гейтом; текущая проверка «скилл упомянут в README» — подстрочная и проходит на устаревших строках.
- Приёмка: `node scripts/compliance.mjs` ловит расхождение таблиц; после правки — зелёный.

### F-17 · worth fixing · live code — CI не видит платформенных дефектов и не проверяет релиз

- Где: `.github/workflows/ci.yml:14-30`.
- Триггер: PR с дефектом, который проявляется только на Windows (F-04, F-11) либо с несовпадающим тегом и версией.
- Влияние: один `ubuntu-latest`, Node 22, только `npm test`. Нет Windows-джобы, нет `core.autocrlf=true`, нет проверки `git describe` против `package.json`, нет проверки чистоты дерева после сборки; заявленный в `docs/installation.md:32` минимум Node 18 не проверяется.
- Проверено: **чтение** — файл целиком.
- Фикс: добавить `windows-latest` (или чекаут с `core.autocrlf=true`), пробу `git check-ignore` на новый каталог, сверку тега и версии на push тега.
- Приёмка: CI краснеет на F-04 и F-11 до их фикса и зелёный после.

### F-18 · note · live code — у релиза 0.62.0 нет даты

- Где: `CHANGELOG.md:5`.
- Триггер: чтение истории релизов.
- Влияние: единственная запись без даты — у текущей версии, при том что шапка файла говорит «Versions and dates come from the git tags», а тег `v0.62.0` существует.
- Проверено: **чтение** — `## [0.62.0]` без даты, `## [0.61.2] — 2026-12-10`.
- Фикс: проставить дату тега.
- Приёмка: запись датирована; при желании — гейт «у каждой версии есть дата».

### F-19 · note · live code — product-index без вызова команды

- Где: `skills/product-index/SKILL.md:13-28`; `skills/product-index/scripts/product.mjs:4-9`.
- Триггер: агент получает задачу «запусти product build».
- Влияние: SKILL.md перечисляет `product scan|build|status|search`, но не даёт вызова — агент угадывает или читает 900-строчный скрипт, что CODESTYLE §10 прямо запрещает. Шапка скрипта утверждает, что `build` и `search` «ещё не готовы», хотя они реализованы.
- Проверено: **чтение** — оба файла.
- Фикс: добавить `node "<skill-dir>/scripts/product.mjs" <scan|status|build|search> ...`; исправить шапку.
- Приёмка: `node scripts/skill-size.mjs` и `node scripts/compliance.mjs` зелёные.

### F-20 · worth fixing · live code — вывод CLI скиллов мимо `Buffer.from`

- Где: `skills/brainstorm/scripts/check-criteria.mjs:214-222`, `skills/test-analysis/scripts/probe.mjs:199-207`, `skills/test-design/scripts/cases.mjs:236-239`, `skills/trace-audit/scripts/walk.mjs:342-352`, `skills/tech-writer/scripts/build-manual.mjs:320-369`, `skills/product-index/scripts/product.mjs:393`.
- Триггер: запуск на Windows с не-ASCII путями и заголовками (корпус двуязычный).
- Влияние: нарушен CODESTYLE §4 («CLI output goes through `Buffer.from(text, "utf8")`, not `console.log`») — агент читает искажённые пути и неверно атрибутирует находки. У `build-manual.mjs` коды выхода 1/2/3 вне карты §5 (0 — успех, 2 — ошибка использования, 1 — ошибка исполнения).
- Проверено: **запуск** — поиск `console.log` по `skills/**/scripts/**/*.mjs`; эталон — `skills/kb-index/scripts/kb.mjs`.
- Фикс: перевести вывод на `process.stdout.write(Buffer.from(text, "utf8"))`; в `build-manual.mjs` вернуть карту 0/2/1.
- Приёмка: в шести файлах нет `console.log`; тесты CLI зелёные.

### F-21 · note · live code — три скрипта без тестов

- Где: `skills/codestyle/scripts/codestyle.mjs` (CLI без теста при покрытых библиотеках), `skills/change-impact/scripts/lib/codemap-js.mjs` (442 строки), `skills/change-impact/scripts/lib/codemap-text.mjs` (88 строк).
- Триггер: правка парсера JS/TS или текстовых эвристик.
- Влияние: единственные языковые пути в `change-impact` без регрессионной сетки, тогда как `codemap-core`, `-fs`, `-fixture`, `-python`, `-rust` покрыты.
- Проверено: **запуск** — состав файлов `skills/{codestyle,change-impact}/scripts/**`.
- Фикс: добавить `codestyle.mjs.test.mjs`, `codemap-js.test.mjs`, `codemap-text.test.mjs` по образцу `codemap-python.test.mjs`.
- Приёмка: `npm test` зелёный, новые файлы в прогоне.

### F-22 · worth fixing · live code — три скилла у порога бюджета

- Где: `skills/spec-review/SKILL.md` (13170 из 13312 байт), `skills/code-review/SKILL.md` (13036 байт), `skills/kb-index/SKILL.md` (217 из 220 строк).
- Триггер: любая правка текста этих скиллов.
- Влияние: у `spec-review` запас 142 байта — одно предложение; правка роняет `npm test`, а единственный разрешённый выход — перенос деталей в `references/`. Это повторяющийся рефакторинг.
- Проверено: **запуск** — замер всех 64 SKILL.md; `node scripts/skill-size.mjs` на baseline зелёный.
- Фикс: вынести детали отчётов и каталог команд в `references/`, вернув запас не меньше 15%.
- Приёмка: `node scripts/skill-size.mjs` зелёный; запас каждого файла ≥ 15% от обоих порогов.

### F-23 · worth fixing · live code — сталкивающиеся триггеры и дублирование шага

- Где: `skills/test-analysis/SKILL.md:3` ↔ `skills/qa-verify-requirements/SKILL.md:3`; `skills/code-review/SKILL.md:3` ↔ `skills/qa-changelog-analyzer/SKILL.md:9`; `skills/tech-writer/SKILL.md:3` ↔ `skills/docs-sanity/SKILL.md:3`; `skills/qa-analyze-test-run/references/triage-placement.md` (таблица «Situation → action», §3.4) ↔ `skills/qa-test-run-triage/SKILL.md:12-14`.
- Триггер: запрос «проверь требования на пробелы», «какие тесты гонять под это изменение», «проверь документацию на противоречия».
- Влияние: обе стороны описывают одну работу и ни одна не называет соседа в отрицательном пространстве описания; у `test-analysis` и `qa-verify-requirements` несовместимые словари находок. Шаг размещения кластеров описан и в `qa-analyze-test-run`, и в `qa-test-run-triage`, при том что `qa-test-run-triage` заявляет «It places nothing itself».
- Проверено: **чтение** — описания всех шести скиллов и `triage-placement.md`; **проход** — построчное сопоставление таблиц двух скиллов.
- Фикс: взаимная граница в каждом описании; шаг размещения оставить одному владельцу, второму — только контракт передачи.
- Приёмка: `node scripts/compliance.mjs` зелёный; в описаниях пар названы соседи.

### F-24 · worth fixing · live code — зеркала `roles/` удваивают тесты

- Где: `roles/` — 247 из 601 отслеживаемых файлов; `package.json:9` (`node --test` без аргументов); `skills/change-impact/scripts/codemap.mjs.test.mjs:30`.
- Триггер: обычный прогон `npm test`.
- Влияние: зеркала побайтово идентичны источнику (232 файла, расхождений 0), но `node --test` запускает и их — 22 тест-файла выполняются дважды, время CI растёт, а счётчик тестов в `CHANGELOG.md:17` завышен. `project()` в тесте codemap регистрирует слушатель `exit` на каждый вызов — отсюда `MaxListenersExceededWarning` в выводе прогона.
- Проверено: **запуск** — сравнение всех файлов `roles/**` с `skills/**`; подсчёт тестовых файлов; наблюдение предупреждения в выводе `npm test`.
- Фикс: исключить `roles/` из `node --test` (или перестать коммитить зеркала и собирать их на упаковке); в тесте codemap — один реестр очистки либо `t.after`.
- Приёмка: `npm test` без `MaxListenersExceededWarning`; зеркала не удваивают прогон.

### F-25 · note · live code — расхождения в TS-слое

- Где: `extensions/git-watch.ts:41-52`; `extensions/kb-gate.ts` и `extensions/product-gate.ts` (разные наборы `OMP_ONLY_MEMBERS`).
- Триггер: `git -C` по нескольким проектам за один вызов bash; хост, у которого часть omp-членов отсутствует.
- Влияние: pi-расширение возвращает только первый сигнал (OpenCode-версия собирает все); детекция omp продублирована с разными наборами проб — при расхождении наборов один гейд уйдёт в pi-разводку, другой в omp.
- Проверено: **чтение** — все файлы `extensions/` и `plugins/opencode/index.ts`.
- Фикс: собирать все сигналы; вынести детекцию хоста в одну функцию с одним набором проб.
- Приёмка: поведение pi и OpenCode совпадает на нескольких затронутых проектах; одна функция детекции.

## Verdict

Шкала: `blocker` / `worth fixing` / `note` (code-review). Итог: **changes required** — 4 blocker, 16 worth fixing, 5 note. Блокеры независимы друг от друга и не требуют рефакторинга: три правки в ядрах и одна строка в `.gitattributes`.

## Влияние и порядок работ

- F-01 и F-02 складываются в один сценарий: секрет в чужой ветке доходит до удалённого репозитория через ostensibly защищённый путь.
- F-03 превращает spec-gate в «всегда разрешено» для плана, написанного с markdown-выделением, — тихая потеря дисциплины без единого сообщения.
- F-04 бьёт по самому репозиторию плагина: новый скилл на Windows-чекауте не попадёт в `git status`, и ни один гейт этого не заметит.
- F-09 и F-10 означают, что ролевые плагины не самодостаточны: агент в `specialist-dev` или `specialist-writer` получает инструкцию открыть файл или запустить CLI, которых в его дереве нет.
- F-15 — единственный слой без тестов при наибольшем числе хостов; цена ошибки там — молчаливо отключённый гейд.

## Next actions

1. **T1 — граница секретов (F-01, F-02).** Два коммита: шаблон legacy-ключа; диапазон пуша. Verify: `node --test hooks/lib/secrets-core.test.mjs`; затем `npm test`.
2. **T2 — spec-gate и заметки (F-03, F-07, F-08).** Снятие выделения в маркере, контекстные строки, нормализация относительных путей. Verify: `node --test hooks/lib/spec-core.test.mjs`.
3. **T3 — игнор-правила (F-04).** Одна строка в `.gitattributes`. Verify: `git check-ignore -v -- probe-dir/` → код 1 на Windows-чекауте.
4. **T4 — mutation-guard и `git add` (F-05, F-06).** Обход глобалов через `parseGitSegment`; tracked-only формы. Verify: `node --test hooks/lib/mutation-guard-core.test.mjs hooks/lib/secrets-core.test.mjs`.
5. **T5 — контракт ролевых плагинов (F-09, F-10).** Гейт резолва ссылок и CLI внутри дерева роли, затем фикс 28 указателей и двух кросс-ролевых вызовов. Verify: `node scripts/compliance.mjs` красный до фикса, зелёный после; `node scripts/compliance.mjs --fix` не меняет дерево.
6. **T6 — инструменты сборки (F-11, F-12, F-13, F-14).** Детект CLI, атомарный бамп, WIP-guard, гейт маркетплейса. Verify: `node scripts/roles.mjs qa` и `node SCRIPTS/roles.mjs qa` дают 39 строк; `npm test` зелёный.
7. **T7 — тесты TS-слоя (F-15).** Чистые функции разводки + тесты. Verify: `npm test`; `node scripts/check-extensions.mjs`.
8. **T8 — документация (F-16, F-18, F-19).** Таблицы ролей, счётчики, `product-gate` в таблицах хостов, дата релиза, вызов product-index. Verify: `node scripts/compliance.mjs`.
9. **T9 — гигиена корпуса (F-20, F-21, F-22, F-23).** Вывод CLI, тесты трёх скриптов, запас бюджета, границы в описаниях. Verify: `npm test`; `node scripts/skill-size.mjs`.
10. **T10 — зеркала и мелочи (F-24, F-25).** Исключить `roles/` из `node --test`, один реестр очистки, сигналы git-watch, единая детекция omp. Verify: `npm test` без `MaxListenersExceededWarning`.
11. **T11 — релиз.** `node scripts/version.mjs set <x.y.z>` (новая логика хуков — minor), затем `node scripts/compliance.mjs --fix`, дата в `CHANGELOG.md`, тег `v*`. Verify: `npm test`; `git status --porcelain` пуст после `--fix`.

## Set aside

- Стилистические и вкусовые замечания к тексту скиллов — в отчёт не попали: не влияют на поведение агента.
- «13 зеркал `report-contract.md` и ручной список `REAL_MIRRORS` в `compliance.mjs`» — не проверял лично; направление вынесено в T5 как часть гейта ссылок, отдельной находкой не числится.
- Перенос `roles/` в артефакты сборки (не коммитить) — решение владельца, а не дефект; в отчёте только исключение из `node --test` (F-24).
- Поведение на живых хостах pi/omp/OpenCode/Codex не проверялось — SDK недоступны.

Recurring: fail-open guard, parser divergence, docs drift
