# PR #7: разбор Windows Playwright и контролируемый прогон

03.11.2026. Исходная опубликованная версия:
`8cf2d6730fca78aff28a75594d37f6905a95a960`. Новый SHA — в PR #7.
Только `frontend/**`; backend, API, общие документы и WebP не изменены.
Публичный intake закрыт, merge не выполнялся.

## Источники и предел расследования

Прочитан полный независимый Windows-отчёт `2026-11-01-windows-pr7-pr8.md`,
фактический прогон 02.11.2026, и архитектурное review PR #7. Его 44/44 настоящих
Chrome/PHP/MariaDB проверок и 25/25 unit не смешиваются со штатными Playwright 37/9.
Ссылки отчёта на `frontend-e2e-ready.txt` и `playwright-failures/` ведут к локальному
QA-worktree на Windows. Эти приложения/ZIP не предоставлены; поиск доступных
файлов их не нашёл, QA-ref на GitHub не опубликован (404). Ниже — разбор каждого
симптома **по отчёту**, исходникам и новому воспроизведению, не анализ недоступных
Windows traces. Полную первопричину старых таймаутов считать установленной нельзя.

Среда этого прогона: Linux x64, Node **24.22.1**, npm **11.9.0**, Playwright
**1.64.1**, Astro **7.4.2**. Cgroup: 8 CPU, 8 GiB RAM; Windows-исполнителя нет.
Штатная установка Chrome for Testing **156.0.8078.4** завершилась exit 1:
загрузка 0 MiB, invalid/truncated ZIP. Это отдельный **ENVIRONMENT_FAILURE**.
Доступный ранее пакет `@sparticuz/chromium@153.0.0` содержит настоящий Chromium
**153.0.8010.0**; его локальные архивы распакованы без смены владельца файлов
(распаковщик пакета получал EINVAL на chown). Браузер успешно запущен через
Playwright. Этот явно обозначенный диагностический браузер не выдаётся за pinned
Chromium 156 или Windows-приёмку. Окружение: [environment.json](evidence/2026-11-03/environment.json).

## Девять прежних FAIL — отдельные выводы

Длительности ниже — завершённый новый прогон **с одним worker**, не старые Windows
измерения. Все девять сценариев прошли также в исходном наборе на Chromium 153.

| № | Windows FAIL 02.11 | Объяснение и классификация | Новый 1-worker результат |
| --- | --- | --- | --- |
| 1 | desktop, products/anchors/FAQ/legal (`:13`), beforeEach `page.goto` | Таймаут до проверки маршрутов. Дефект route/assertion не установлен. ENVIRONMENT/UNCONFIRMED: CPU 94–100%, свободно около 0,7 GB и измеренный IPv6→IPv4 overhead ~2 s — возможные факторы, не доказанная первопричина. `goto` по-прежнему ждёт load. | PASS, 5,070 s |
| 2 | desktop, mobile menu (`:32`), beforeEach `page.goto` | Меню не дошло до assertions; это не доказательство поломки Enter/Escape. Та же неподтверждённая причина навигации; новый прогон проверяет keyboard/focus/resize полностью. | PASS, 0,948 s |
| 3 | desktop, all cards (`:54/:59`), stable-click `okhotnichi-nochi` | Тест сразу после предзаполнения начинал обратную прокрутку к следующей карточке, хотя предыдущий CTA ещё выполнял smooth scroll. Это реальный пробел синхронизации harness; связь именно с Windows timeout без trace не доказана. Теперь ждём геометрическую конечную позицию contact и focus, сохраняя анимации и обычный click без force. | PASS, все 8 slug, 9,751 s |
| 4 | desktop, axe (`:195`) | Scan не завершился в budget; отчёт не содержит полученных violations. Это не PASS и не подтверждённый accessibility bug. RESOURCE/UNCONFIRMED; прежние tags/assertion сохранены, шаг axe выделен в отчёте. | PASS, 0 violations, 1,919 s весь тест |
| 5 | mobile width 768, screenshot/context/trace | Отчёт группирует эти ошибки без точной привязки каждой secondary error к ширине. Screenshot workload доказан отдельно: DPR=3 давал 2304×23322, ~20 MiB PNG. Теперь CSS-scale сохраняет весь кадр и эмуляцию устройства, но уменьшает растр в 9 раз по площади. Связь конкретного Windows timeout с RAM/CPU не доказана. | PASS, 2,745 s |
| 6 | mobile width 1024, screenshot/context/trace | Та же группа RESOURCE/ARTIFACT_FAILURE. Исходный новый screenshot: 3072×17880. Timeout закрытия context и повреждённый trace не являются layout assertion. Сохранены screenshot и trace; один worker исключает одновременные тяжёлые снимки по умолчанию. | PASS, 2,272 s |
| 7 | mobile width 1440, screenshot/context/trace | Та же группа; исходный screenshot: 4320×18570. Truncated ZIP нельзя доказательно объяснить ни диском, ни антивирусом, ни конкретным kill без оригинальных логов. Новые failure traces из baseline проверены ZIP CRC и читаются. | PASS, 3,141 s |
| 8 | mobile, axe (`:195`) | Незавершённый scan, а не выявленные нарушения. Новый scan полного документа с теми же WCAG tags и assertion [] завершился. Отдельный старый успешный axe не заменял этот FAIL. | PASS, 0 violations, 1,742 s весь тест |
| 9 | mobile, no-JS (`:203`), beforeEach navigation | Подтверждённый лишний шаг harness: общий hook открывал JS-страницу, затем тест создавал вторую no-JS страницу. Сбой происходил ещё на первой, не проверяющей no-JS. Тест вынесен в собственный spec без общего hook; его настоящая навигация и все assertions сохранены. Причина старого transport timeout отдельно не доказана. | PASS, 0,686 s |

**Нельзя заключить «девять Windows дефектов исправлены»:** последовательный Linux
baseline уже прошёл эти девять случаев. Нужен повтор на том же Windows/pinned
browser без фоновых install/build/DB suites и с сохранением исходных traces.
Новые данные подтверждают работоспособность сценариев и устраняют найденные
недостатки harness, но не реконструируют недоступную Windows трассу.

## Найденный дефект приложения и изменения

Исходный набор в новой среде: **44 PASS / 2 FAIL**, exit 1, 239,781 s.
Оба FAIL — реальные overflow assertions desktop 320/375, не таймаут команды.
Системный serif fallback расширял `approach h2` («Сдержанность.»): scrollWidth
342 при viewport 320 и 408 при 375. Диагностика по DOM:
[overflow-diagnosis.txt](evidence/2026-11-03/overflow-diagnosis.txt).

Минимальная CSS-правка только этого заголовка на малых экранах: адаптивный размер
и перенос длинного слова как fallback. Не скрываем overflow и не обрезаем текст.
Hero crop, сетки/цвета/концепция и реальные изображения сохранены.

Harness:

- Один worker по умолчанию; явный `--workers=2` для сравнения. Retries=0, test
  timeout **30 s**, assertion timeout **5 s**, startup timeout **120 s** не увеличены.
- Сохранены **46 сценариев**, все исходные assertions, оба профиля и полный axe.
  Добавлены HTTP 200 при начальном goto, focus/конечная позиция после CTA и проверка
  scrollWidth относительно **заданной** ширины (мобильный viewport expansion не
  должен превращать overflow в ложный PASS).
- CSS-scale снимков без изменения deviceScaleFactor=3; hero/full-page прикреплены
  через индивидуальный outputPath. Перед full-page — scroll в начало: sticky header
  не попадает в середину длинного кадра. Ничего не скрываем ради снимка.
- No-JS тест имеет только свой no-JS context; trace остаётся retain-on-failure.
  Добавлен JSON reporter и именованные steps для goto/scroll/screenshot/axe.
- Явный `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` позволяет диагностировать доступным
  Chromium; без переменной используется штатный pinned browser. Версию обязательно
  указывать в QA, автоматической незаметной подмены нет.

Рекомендация одного worker совпадает с [Playwright CI guidance](https://playwright.dev/docs/ci).
Проверки stable/receives-events не отключались: [actionability](https://playwright.dev/docs/actionability).

## Выполненные команды

Все команды из `frontend/`, prerequisites последовательно. Логи сохраняют exit
и длительность, поздний вывод не считается успешным exit.

| Команда | Результат |
| --- | --- |
| `npm ci --no-fund --no-audit` | PASS, exit 0, 286 packages, 28,218 s |
| `npm run check` после ci | PASS, exit 0, 0 errors/warnings/hints, 17,049 s |
| `npm run build` после ci | PASS, exit 0, 5 страниц, 2,691 s |
| `npm test` после build | PASS, exit 0, 25/25, 32,377 s |
| `npx playwright install chromium` | FAIL окружения, exit 1, invalid ZIP, 28,502 s |
| Исходный E2E, Chromium 153, `--workers=1` | Завершён: 44 PASS / 2 FAIL, exit 1, 239,781 s |
| Исправленный E2E, Chromium 153, `--workers=1` | **46/46 PASS**, exit 0, 131,742 s; flaky/skipped=0 |
| Итоговое сравнение `npm run test:e2e -- --workers=2` | **46/46 PASS**, exit 0, 69,980 s; flaky/skipped=0 |
| Итоговый `npm run check` | PASS, exit 0, 0 errors/warnings/hints, 10,774 s |
| Итоговый `npm run build` | PASS, exit 0, 5 страниц, 3,239 s |
| Итоговый `npm test`, попытка 1 | **24 PASS / 1 CANCELLED**, exit 1, 54,047 s; real-timer test превысил 40 s budget |
| Итоговый `npm test`, изолированный повтор | **25/25 PASS**, exit 0, 32,809 s; timeout не менялся |
| `npm run test:proxy` | **1/1 PASS**, exit 0, 6,755 s |
| `npm run test:proxy:cli` | **1/1 PASS**, exit 0, 7,789 s: настоящий Astro 4324 → Node fixture 18082, health 200 / leads 201 / foreign Origin 403 |

Для первых двух browser запусков использовался временный `playwright.local.config.ts`,
импортировавший основной config и переопределявший **только** launchOptions:
`executablePath=/tmp/artel36-chromium/chromium`, стандартные Chromium flags
`--no-sandbox`, `--disable-dev-shm-usage`. Временный config в PR не входит.
Итоговый запуск использует committed config и явную переменную пути браузера,
без дополнительного config. Источник страницы — настоящий foreground Astro
localhost:4324, Python helper отсутствует. API mocks только в штатных form tests;
реальная PHP/DB цепочка в этой среде **не запускалась**.

Логи: [evidence/2026-11-03](evidence/2026-11-03).
Машиночитаемый результат одного worker:
[e2e-single-worker-results.json](evidence/2026-11-03/e2e-single-worker-results.json).
Размеры исходных PNG: [baseline-screenshots.json](evidence/2026-11-03/baseline-screenshots.json).
Целостность двух baseline failure ZIP: [baseline-trace-integrity.json](evidence/2026-11-03/baseline-trace-integrity.json).

## Визуальный контроль и ограничения

Проверены WebP, hero crop и full-page снимки **320/375/768/1024/1440**;
горизонтальный overflow отсутствует в обоих профилях. Все восемь карточек загружают
свои WebP и передают точные slug. Видимых наложений на просмотренных снимках не
найдено; небольшая коррекция заголовка не меняет остальные секции. Проверены
мобильное меню/клавиатура/фокус, legal routes и no-JS gate. OG проверен в build tests.
SHA256 всех **10/10 WebP** совпал с исходным manifest:
[media-integrity.json](evidence/2026-11-03/media-integrity.json).

Снимки без обработки: [375 px](evidence/2026-11-03/mobile-375.png),
[1440 px](evidence/2026-11-03/desktop-1440.png). Остальные hero/full-page находятся
в локальном Playwright report; их размеры и bytes сохранены в
[final-screenshots.json](evidence/2026-11-03/final-screenshots.json).
Mobile full-page теперь имеет ширину ровно заданные CSS px; исходный PNG при
320 был шириной 1026 device px (342 CSS px), что подтверждает прежний ложный PASS
мобильного overflow assertion относительно расширенного innerWidth.

Итоговая попытка unit с real-timers была отменена: wall duration теста 50,925 s
при лимите 40 s, а не assertion failure формы. Параллельно инструмент обрабатывал
большие full-page изображения. **Связь с паузой/нагрузкой среды вероятна, но не
измерена profiler и не считается доказанной.** Исходники формы и теста не менялись;
изолированный повтор с тем же лимитом прошёл 25/25. Неуспешный запуск сохранён в
[test-final-attempt1.txt](evidence/2026-11-03/test-final-attempt1.txt), не объявлен PASS.
Первый итоговый check также включил временный диагностический файл и дал один
unused-import hint (exit 0); после удаления временных файлов итоговый check чистый.

Оба полных исправленных E2E завершены без failed/skipped/flaky, 46/46 с одним
worker и отдельно 46/46 с двумя. Это два прогона одного набора, не 92 разных теста.
[JSON сравнения двух worker](evidence/2026-11-03/e2e-two-worker-results.json).
Тяжёлые mobile width-тесты уменьшились с 11–17 s до 2–3 s на одном worker этой
среды; это наблюдение для совокупности изменений, не изолированный benchmark CPU/RAM.

Форма/валидация/15 s notice/30 s unknown/ручное предупреждение не изменены.
Идемпотентность описана в [техническом предложении](IDEMPOTENCY_PROPOSAL.md):
ключ, fingerprint, атомарность lead+outbox+replay, конфликт, срок, security/rate-limit,
жизненный цикл памяти вкладки, явный ручной retry и совместная DB/E2E приёмка.
Это проект для архитектора и backend, **не новая версия API**.

Остаются: Windows clean ci/check/build с успешными exit; повтор 46/46 на pinned
Chromium 156 и Windows; доступ к первоначальным Windows traces для окончательной
локализации старых таймаутов; согласование идемпотентности и production/legal/hosting
приёмка. Успех локального mock-E2E не подтверждает COMMIT, SMTP/Telegram или публичную
готовность. Публичный сбор ПД не открыт.
