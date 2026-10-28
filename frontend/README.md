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

Backend в базовом main ещё не реализован. Frontend **не содержит API-заглушки**. После его реализации запустите PHP/MySQL по `backend/README.md`, обеспечив доступность `http://127.0.0.1:8080/api/v1/health` и POST `/api/v1/leads`.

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

В шаблоне `API_PROXY_TARGET=http://127.0.0.1:8080`. Vite проксирует только `/api/v1` на локальный backend; браузер отправляет same-origin `fetch('/api/v1/leads')`. Origin сохраняется (`changeOrigin: false`); сервер должен разрешать **конкретный** адрес frontend `http://localhost:4321` (или `http://127.0.0.1:4321`, если он используется) в своей локальной Origin-проверке. Не добавляйте `Access-Control-Allow-Origin: *`, не отключайте серверную проверку Origin. Параметр proxy намеренно ограничен loopback HTTP с явным портом. Он используется в dev, а не создаёт API в статической сборке.

Синтетическая заявка: имя `Тест`, номер `+79990000000`, выбранный slug или `null`, пустой комментарий, отдельная галочка. Это fixture, не реальный контакт. Успех только после HTTP 201 с JSON `status: accepted` и непустым `id`. Проверить реальную запись в MySQL, SMTP и обезличенный Telegram должен интеграционный QA после backend PR.

Без API / при 400, 403, 415, 422, 429, 5xx / ошибке сети / таймауте нет ложного успеха. Поля сохраняются для исправления; повторный клик заблокирован во время pending. После сетевого сбоя результат может быть неизвестен: новый запрос может создать дубль, поскольку контракт не предусматривает idempotency key. Таймаут — 15 секунд, автоматического retry нет. Ни имя, ни телефон не попадают в URL, storage, analytics или клиентские логи.

## Тесты браузера

```sh
npx playwright install chromium
npm run test:e2e
```

Playwright автоматически запускает dev server на `127.0.0.1:4321`. Два профиля: desktop Chromium и мобильный Chromium с параметрами iPhone 13 (не проверка Safari). 23 сценария × 2 профиля: меню/клавиатура, каталог/slug, FAQ, юридические страницы/404, валидация, payload, повторные клики, 201/некорректные ответы/сеть, пять ширин, axe, работа без JS. API мокируется **только в тестах**. Скриншоты/trace/report пишутся в игнорируемые `test-results/` и `playwright-report/`.

Для уже запущенного локального сервера:

```powershell
$env:PLAYWRIGHT_BASE_URL = 'http://127.0.0.1:4321'
npm run test:e2e
```

```sh
PLAYWRIGHT_BASE_URL=http://127.0.0.1:4321 npm run test:e2e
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

`public/images/hero.svg` и восемь `public/images/products/<slug>.svg` — оригинальные локальные векторные заглушки, созданные для проекта. Они явно названы эскизами; это не фотографии реальных товаров. Шрифты — системные Georgia/Times New Roman и Arial/Helvetica, дополнительных font-файлов и лицензируемых сторонних ассетов нет.

Для замены положите `public/images/hero.webp` и `public/images/products/<slug>.webp` согласно `docs/CONTENT_AND_MEDIA.md`, затем пересоберите. Импорт каталога и имена API не меняются. Hero — широкая композиция с допустимым мобильным кропом; карточки используют 4:5 / object-fit cover. Размеры и lazy loading уже заданы. Проверьте актуальность alt после передачи изображений. `og-artel36.png` (1200×630) — готовая растровая social-карточка; её SVG-исходник рядом. PNG можно пересоздать: `node --input-type=module -e "import sharp from 'sharp'; await sharp('public/images/og-artel36.svg').png().toFile('public/images/og-artel36.png')"` (sharp поставляется Astro).

## SEO / production gate

Без `PUBLIC_SITE_URL` сборка — preview: `noindex, follow`, robots запрещает обход, sitemap без вымышленных URL, canonical отсутствует. Для реального production укажите **подтверждённый HTTPS origin без пути** в `.env` и выполните build. Не подставляйте пример/localhost/GitHub URL. Настройка отклоняет очевидные placeholder/небезопасные адреса; принадлежность домена и HTTPS необходимо подтвердить отдельно.

С production origin автоматически появляются canonical, абсолютные OG URL, sitemap на четыре публичные страницы и robots с закрытым `/api/`. JSON-LD WebSite/Organization/ItemList строится из того же каталога; нет Offer, цен, рейтингов, адресов или даты основания. Публичный сбор ПД остаётся закрытым **независимо от PUBLIC_SITE_URL**.

До публичной формы требуется отдельный согласованный PR: заполнить оператора, сроки и отзыв согласия, подтвердить HTTPS/РФ-хостинг/backup, реализованный PHP API, обновить тексты/gate и при необходимости версию согласия вместе с архитектором. Клиентский gate не заменяет серверную защиту.

## CI и пределы этого PR

Корневой CI, backend, контракты, AGENTS.md и PROJECT_STATUS.md не меняются. Существующий Foundation checks проверяет только архитектурные файлы и JSON. Архитектору нужно добавить frontend job (`npm ci`, `npm run check`, build, unit/DOM, установка Chromium и Playwright) в отдельном изменении `.github/**`.

Фактические результаты и ограничения: [qa/REPORT.md](qa/REPORT.md). Не считать подготовленный сценарий выполненным тестом или локальный HTML публичным production-релизом.
