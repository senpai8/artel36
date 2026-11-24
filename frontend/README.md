# АРТЕЛЬ 36 — frontend

Статический Astro 7 + TypeScript лендинг учебной колбасной мастерской. Без React runtime, внешних шрифтов, трекеров, CDN, корзины и платежей. Исходный каталог импортируется из `../contracts/products.json`; запускайте из полного checkout репозитория, не копируйте только `frontend/`.

## Запуск (Windows PowerShell / macOS)

Node.js 22.12+ (проверено на Node 24.22.1), npm. Из корня репозитория:

```sh
cd frontend
npm ci
npm run dev
```

Откройте `http://localhost:4321`. Форма разрешена только на loopback-хостах (`localhost`, `127.0.0.1`, `[::1]`) и только для вымышленных данных. На публичном hostname поля заблокированы. Это преднамеренный gate по AGENTS.md, а не готовность к публичному сбору ПД. Без JavaScript форма также заблокирована; GET с телефоном невозможен.

```sh
npm run check
npm run build
npm test
npm run preview
```

`npm test` проверяет уже собранный `dist/`, поэтому сначала выполните build. Сборка содержит `/`, `/privacy/`, `/consent/`, `/terms/`, `404.html`, `robots.txt`, `sitemap.xml`. Хостинг должен отдавать `404.html` с HTTP 404 для неизвестных страниц; SPA fallback не нужен.

## Совместная работа с настоящим backend

Backend разрабатывается отдельно в PR #8. Frontend **не содержит API-заглушки**. После его реализации запустите PHP/MySQL по `backend/README.md`, обеспечив доступность `http://127.0.0.1:8080/api/v1/health` и POST `/api/v1/leads`.

Создайте локальный `.env`:

PowerShell:

```powershell
Copy-Item .env.example .env
npm run dev
```

macOS:

```sh
cp .env.example .env
npm run dev
```

В шаблоне `API_PROXY_TARGET=http://127.0.0.1:8080`. Vite проксирует только `/api/v1` на локальный backend; браузер отправляет same-origin `fetch('/api/v1/leads')`. Origin сохраняется (`changeOrigin: false`); задайте в backend `APP_ORIGIN=http://localhost:4321`; сервер должен разрешать **конкретный** адрес frontend `http://localhost:4321` (или `http://127.0.0.1:4321`, если он используется) в своей локальной Origin-проверке. Не добавляйте `Access-Control-Allow-Origin: *`, не отключайте серверную проверку Origin. Параметр proxy намеренно ограничен loopback HTTP с явным портом. Он используется в dev, а не создаёт API в статической сборке.

Синтетическая заявка: имя `Тест`, номер `+79990000000`, выбранный slug или `null`, пустой комментарий, отдельная галочка. Это fixture, не реальный контакт. Успех только после HTTP 201 с JSON `status: accepted` и непустым `id`. Проверить реальную запись в MySQL, SMTP и обезличенный Telegram должен интеграционный QA после backend PR.

Без API / при 400, 403, 415, 422, 429, 5xx / ошибке сети / таймауте нет ложного успеха. Поля сохраняются для исправления; повторный клик заблокирован во время pending. После сетевого сбоя результат может быть неизвестен: новый запрос может создать дубль, поскольку контракт не предусматривает idempotency key. Через 15 секунд появляется сообщение о задержке, через 30 секунд ожидание отменяется. Таймаут, обрыв сети или неподтверждённый ответ 201 дают состояние «Результат отправки неизвестен»: сервер мог выполнить COMMIT. Ввод и согласие сохраняются, кнопка ручного повтора предупреждает о дубле. Автоматического retry нет. Ни имя, ни телефон не попадают в URL, storage, analytics или клиентские логи.

## Тесты браузера

```sh
npx playwright install chromium
npm run test:e2e
```

Playwright автоматически запускает штатный Astro CLI на `localhost:4324` в foreground (`--ignore-lock`), не использует чужой сервер. Порт должен быть свободен. Два профиля: desktop Chromium и мобильный Chromium с параметрами iPhone 13 (не проверка Safari). 23 сценария × 2 профиля: меню/клавиатура, каталог/slug, FAQ, юридические страницы/404, валидация, payload, повторные клики, 201/некорректные ответы/сеть, пять ширин, axe, работа без JS. API мокируется **только в тестах**. Скриншоты/trace/report пишутся в игнорируемые `test-results/` и `playwright-report/`.

По умолчанию **один worker**, retries=0 и прежний test budget 30 секунд.
Для сравнения на свободной машине: `npm run test:e2e -- --workers=2`.
Не запускайте ci/build/backend integration одновременно с измерением браузерного
набора. Сначала дождитесь успешного exit каждой prerequisite-команды. При внешнем
таймауте завершайте всё дерево только своего запуска и отмечайте TIMEOUT; поздний
вывод дочернего процесса не означает PASS.

Все 46 сценариев сохранены. Проверка карточек работает с обычной анимацией и
дожидается фактического завершения scroll к форме, прежде чем нажать следующую.
Снимки используют `scale: "css"`: мобильная эмуляция сохраняет DPR=3, но PNG не
раздувается в девять раз по площади. Hero и full-page снимки прикреплены к каждому
тесту через `test.info().outputPath`; full-page делается с прокруткой в начало.
Trace по-прежнему `retain-on-failure`; JSON с длительностями/steps находится в
`test-results/results.json`. Набор axe и assertions не сокращены.

Для диагностики среды без скачиваемого pinned Chromium предусмотрен **явный**
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` с абсолютным путём к установленному Chromium.
Без него используется стандартный браузер Playwright. Не подставляйте другой
браузер молча: указывайте его версию в отчёте; такой прогон не заменяет приёмку на
pinned browser и Windows. Пример для Linux:

```sh
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/absolute/path/to/chromium npm run test:e2e
```

Разбор девяти Windows FAIL и результатов контролируемого прогона:
[QA 03.11.2026](qa/2026-11-03-playwright.md). Предложение для общего решения:
[Idempotency-Key](qa/IDEMPOTENCY_PROPOSAL.md) — API этим PR не изменяется.

Для уже запущенного локального сервера:

```powershell
$env:PLAYWRIGHT_BASE_URL = 'http://localhost:4324'
npm run test:e2e
```

```sh
PLAYWRIGHT_BASE_URL=http://localhost:4324 npm run test:e2e
```

`npm test` дополнительно выполняет DOM-тесты реального обработчика формы в Happy DOM с синтетическим fetch. Это не заменяет браузер, MySQL E2E или измерения Lighthouse. Happy DOM может вывести предупреждение об исполнении JavaScript: тест выполняет только локальный код этого checkout, не загружает пользовательские/удалённые скрипты.

## Архитектура и файлы

- `src/layouts/Layout.astro`: HTML, метаданные, OG и JSON-LD, header/footer.
- `src/pages/index.astro`: секции главной, FAQ, structured data.
- `src/pages/[document].astro`: три самостоятельных юридических маршрута, явно помеченные черновиками.
- `src/components/`: Header, Footer, ProductCard, LeadForm.
- `src/lib/catalog.ts`: единственный импорт общего каталога, автоматический выбор готовой WebP или локальной SVG.
- `src/scripts/`: доступное раскрывающееся меню, observer-анимации, реальный обработчик формы.
- `src/styles/global.css`: токены, сетки 320–desktop, типографика, видимый focus, reduced-motion, print.
- `tests/`: unit/build/DOM и Playwright smoke; `qa/`: фактический отчёт и скриншоты.

Текст доступен в статическом HTML. Меню — disclosure, не модальное окно: Tab идёт по обычному порядку, Escape возвращает фокус кнопке, клик вне меню/по ссылке закрывает его. Нет focus trap. Без JS ссылки остаются в потоке. Анимации декоративные, отключаются при reduced-motion; содержимое доступно без JS.

## Изображения

Подключены 10 переданных WebP без перекодирования: hero 1920×1080, OG 1733×908 и восемь товаров. Имена с `(1)` и опечатками приведены к slug из контракта (см. qa/MEDIA_SHA256.json). Автоподстановка по slug сохранена. OG выбирает WebP при наличии, PNG остаётся резервным. Товарные фотографии показываются в 4:5 на всех ширинах; hero использует `object-position: 80% center`. Результаты браузерной проверки кропа и пяти ширин: [QA 03.11.2026](qa/2026-11-03-playwright.md); это не production-приёмка.


`public/images/hero.svg` и восемь `public/images/products/<slug>.svg` — оригинальные локальные векторные заглушки, созданные для проекта. Они явно названы эскизами; это не фотографии реальных товаров. Шрифты — системные Georgia/Times New Roman и Arial/Helvetica, дополнительных font-файлов и лицензируемых сторонних ассетов нет.

Для следующей замены положите готовые WebP по тем же путям и пересоберите. При изменении размеров обновите width/height в разметке и OG-метаданных. Не перекодируйте переданные оригиналы без согласования.

## Регрессия dev proxy

В Astro 7 проверка trailingSlash предшествует Vite proxy. Интеграция `local-api-routing` задаёт `ignore` только при `dev`; статическая сборка сохраняет `always`. Пути API не переписываются. После изменения `.env` перезапустите dev server.

```sh
npm run test:proxy
```

Проверка занимает порт 4321 (предварительно остановите свой dev server), поднимает настоящий Astro и локальный HTTP-дублер на свободном порту, проверяет GET health, POST leads, тело, Origin и передачу 422 без редиректа. Это транспортный regression test, не PHP/MySQL E2E. Для настоящего backend выставьте API_PROXY_TARGET на его порт (например 18080), APP_ORIGIN — строго адрес страницы, затем проверьте health и синтетическую форму.

## SEO / production gate

Без `PUBLIC_SITE_URL` сборка — preview: `noindex, follow`, robots запрещает обход, sitemap без вымышленных URL, canonical отсутствует. Для реального production укажите **подтверждённый HTTPS origin без пути** в `.env` и выполните build. Не подставляйте пример/localhost/GitHub URL. Настройка отклоняет очевидные placeholder/небезопасные адреса; принадлежность домена и HTTPS необходимо подтвердить отдельно.

С production origin автоматически появляются canonical, абсолютные OG URL, sitemap с главной страницей (юридические черновики имеют noindex и пока исключены из sitemap) и robots с закрытым `/api/`. JSON-LD WebSite/Organization/ItemList строится из того же каталога; нет Offer, цен, рейтингов, адресов или даты основания. Публичный сбор ПД остаётся закрытым **независимо от PUBLIC_SITE_URL**.

До публичной формы требуется отдельный согласованный PR: заполнить оператора, сроки и отзыв согласия, подтвердить HTTPS/РФ-хостинг/backup, реализованный PHP API, обновить тексты/gate и при необходимости версию согласия вместе с архитектором. Клиентский gate не заменяет серверную защиту.

## CI и пределы этого PR

Корневой CI, backend, контракты, AGENTS.md и PROJECT_STATUS.md не меняются. Существующий Foundation checks проверяет только архитектурные файлы и JSON. Архитектору нужно добавить frontend job (`npm ci`, `npm run check`, build, unit/DOM, установка Chromium и Playwright) в отдельном изменении `.github/**`.

Фактические результаты и ограничения: [qa/REPORT.md](qa/REPORT.md). Не считать подготовленный сценарий выполненным тестом или локальный HTML публичным production-релизом.

## Повторная QA-проверка от 01.11.2026

Отчёт этого этапа: [qa/2026-11-01-followup.md](qa/2026-11-01-followup.md). Лимиты имени 2–80 и комментария 0–1000 считаются по Unicode codepoints, не по UTF-16 units. HTML maxlength этих полей удалён, чтобы браузер не обрезал допустимые emoji. Строки передаются без скрытого trim; серверные границы проверяются до fetch. В имени запрещены ASCII controls/DEL; в телефоне разрешён только обычный ASCII-пробел; комментарий допускает переводы строк, но не NUL. Изолированные UTF-16 surrogate запрещены.

Для Windows нужен Node.js 24 LTS. Команды выполнять из frontend:

```powershell
node --version
npm.cmd ci
npm.cmd run check
npm.cmd run build
npm.cmd test
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

npm test занимает примерно 30 секунд: два сценария с настоящими таймерами (ответ через 22,25 секунды и timeout через 30 секунд) выполняются одновременно. Fetch в DOM-тестах — тестовый дублер; они не доказывают COMMIT или реальную потерю соединения с PHP.

Отдельная проверка именно CLI и заданных портов:

```powershell
npm.cmd run test:proxy:cli
```

По умолчанию ОС выделяет свободные порты для Astro CLI и синтетического HTTP upstream. Фиксированные 4324/18082 больше не требуются, поэтому BankLab останавливать не нужно. При необходимости задайте ARTEL_PROXY_ASTRO_PORT и ARTEL_PROXY_UPSTREAM_PORT (0 — автоматический выбор, 1–65535 — конкретный порт). Это не PHP/MySQL E2E. Проверяются health 200, тело/Origin, 201 и чужой Origin 403. Готовность подтверждается уникальным маркером своего upstream перед POST; чужой сервер не принимается за тестовый. При занятом заданном порте тест падает, не завершает чужой процесс. Между освобождением порта Astro и запуском CLI остаётся короткая гонка: в таком случае ожидается явный отказ проверки, а не обращение к другому приложению.

Для настоящего PHP/MySQL в отдельном QA checkout настройте backend по его README (изолированная тестовая БД, APP_ENV=local, LEADS_ENABLED=true). В терминале backend:

```powershell
$env:APP_ORIGIN = 'http://localhost:4324'
php -S 127.0.0.1:18082 -t public router.php
```

В другом терминале frontend:

```powershell
$env:API_PROXY_TARGET = 'http://127.0.0.1:18082'
npm.cmd run dev -- --ignore-lock --host 127.0.0.1 --port 4324
```

Откройте именно http://localhost:4324. Проверьте health и форму с вымышленными данными, затем независимо подтвердите UUID в leads и две записи outbox. Наличие ready в логе или HTTP 201 от тестового upstream не заменяет эту проверку. Python preview-helper не использовать. Не отключать Origin-защиту.

Идемпотентность требует отдельного решения архитектора с backend: согласовать ключ, срок хранения, атомарное резервирование в БД, повтор того же ответа при одинаковом payload и конфликт при ином payload. Текущий v1 не изменён, frontend не добавляет собственный ключ/поле и не повторяет запрос автоматически.


## Юридические черновики и подготовка Netlify — 24.11.2026

Маршруты /privacy/, /consent/, /terms/ используют общий шаблон
[document].astro и данные src/lib/legal-documents.ts. В политике 12 разделов,
есть оглавление, переходы между документами, отдельные стили печати и
явные незаполненные сведения. Редакция draft-2026-11-24 — редакционная;
API consent_version остаётся v1. Все три документа остаются noindex даже
при назначенном production origin. Изменение legalDraft не открывает форму.

Инструкция и решение для архитектора: [deploy/NETLIFY.md](deploy/NETLIFY.md).
Неактивный проект конфигурации: [deploy/netlify.toml.example](deploy/netlify.toml.example).
Корневой netlify.toml в этом этапе не добавляется; deployment не выполнен.

Фактический статус проверок этого этапа:
[qa/2026-11-24-legal-netlify.md](qa/2026-11-24-legal-netlify.md).
Подготовлены 3 новых unit/build-теста и 38 новых Playwright cases
(19 сценариев × 2 проекта); это количество определений, не результат запуска.
Скриншоты юридических страниц создаются Playwright в test-results и
прикладываются к HTML-отчёту при выполнении тестов.

Пример явного выбора портов CLI-теста в PowerShell:

```powershell
$env:ARTEL_PROXY_ASTRO_PORT = '14324'
$env:ARTEL_PROXY_UPSTREAM_PORT = '18084'
npm.cmd run test:proxy:cli
Remove-Item Env:ARTEL_PROXY_ASTRO_PORT
Remove-Item Env:ARTEL_PROXY_UPSTREAM_PORT
```
