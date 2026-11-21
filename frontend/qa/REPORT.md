> Актуальный разбор Windows Playwright от 03.11.2026: [2026-11-03-playwright.md](2026-11-03-playwright.md).

> Текущее продолжение от 01.11.2026: [2026-11-01-followup.md](2026-11-01-followup.md).

> Актуальные исправления и ограничения от 29.10.2026: [2026-10-29-fixes.md](2026-10-29-fixes.md). Ниже — исторический отчёт первого этапа.

# Frontend QA — 28 октября 2026

Ветка `feature/frontend-landing`; база — актуальная на старте `main`, `dafa00edc4abdd891b044cfc821ed56da6703680` (после merge PR #6). Изменения ограничены `frontend/**`. Точный SHA итогового коммита указан в PR. Это результаты frontend-проверок, не подтверждение production или backend E2E.

## Реализовано

- Astro static + TypeScript, безопасные системные кириллические serif/sans, CSS tokens и сетки.
- Header, мобильное disclosure-меню, hero с двумя якорными CTA, история названия, преимущества интерфейса, восемь карточек, визуальная концепция, native FAQ, форма, footer.
- Восемь позиций импортируются из неизменённого `contracts/products.json`; карточки передают точный slug в форму. Составы доступны через native details, текст есть в build HTML.
- Локальные original SVG-заглушки hero/8 товаров, favicon, PNG OG 1200×630. Готовые WebP автоматически выбираются при следующей сборке.
- Same-origin POST `/api/v1/leads`, контракт v1, явное unchecked согласие, ошибки, 15s timeout, pending/double-click lock, успех только при 201 + корректном acknowledgement. Нет mock в приложении.
- `/privacy/`, `/consent/`, `/terms/` — самостоятельные честные черновики. До оператора/HTTPS/РФ-размещения public gate блокирует ввод; ссылки документов остаются рабочими.
- Статические SEO/GEO, один H1 на страницу, lang ru, уникальные title/description, OG, JSON-LD WebSite/Organization/ItemList. Production URL только из env; preview noindex/закрытый robots без ложного canonical.
- README с Windows/macOS-командами, loopback proxy, ограничениями интеграции, заменой media, тестами и задачей архитектору по CI.

## Фактические проверки

| Проверка | Результат |
| --- | --- |
| `npm ci --no-fund` | Успешная чистая установка lockfile, 286 пакетов |
| `npm run build` | Успешно; 5 HTML-страниц + robots/sitemap |
| `npm run check` | 0 ошибок, 0 предупреждений, 0 hints |
| `npm test` | **21 passed**, 0 failed: contract, build, DOM-handler, contrast |
| `npm run test:e2e -- --list` | Обнаружено **46** сценариев (23 × desktop/mobile Chromium) |
| Playwright запуск | **Не завершён**: отсутствовал Chromium executable, остановка на первом тесте |
| `npx playwright install chromium` | **Неудачно**: сервер загрузки вернул пустой/невалидный ZIP (`End of central directory record signature not found`) |
| Browser UI smoke | Desktop hero, каталог/slug, мобильное меню/клавиатура/Escape/закрытие по ссылке, переход на `/consent/` — проверены в доступном Chrome |
| Responsive DOM measurements | Нет горизонтального переполнения при iframe viewport widths 320 / 375 / 768 / 1024 / 1440 |
| axe WCAG 2 A/AA + 2.1 AA | 0 violations на каждой из 5 ширин; **color-contrast incomplete**, требуется ручное рассмотрение |
| Контраст основных цветов | 9 пар текста/фона прошли расчёт ≥4.5:1 |
| Lighthouse | **Не измерен**; баллы 90+ не заявляются |
| Реальный API → MySQL → SMTP/TG | **Не выполнено**: backend/хостинг/credentials вне этого PR |

DOM-тесты выполняют реальный TypeScript-обработчик формы в Happy DOM; fetch подменяется только в тестах. Подтверждены точное тело запроса, запрет повторной отправки, сброс согласия после успешного 201, сохранение полей при ошибках, 200/204/400/403/404/415/422/429/500/503, сеть, некорректный 201, отсутствие согласия, public gate и все восемь slug. Это не браузерный Playwright прогон и не тест записи в БД.

Браузерная проверка проводилась на **собранном `dist/`**. Внешний preview изолирует frontend и не видит `../contracts`, поэтому для QA использовалась отдельная временная копия статической сборки без изменения импорта общего контракта. Временная iframe-страница и axe-сканер не входят в production.

Фактические измерения с классической вертикальной полосой прокрутки: viewport 320 → clientWidth/scrollWidth 305/305; 375 → 360/360; 768 → 753/753; 1024 → 1009/1009; 1440 → 1425/1425. Это проверка CSS viewport, не тест физических iOS/Android устройств. Safari/WebKit ещё не проверен.

## Исправления по результатам

1. Добавлены Node type definitions и уточнён тип словаря ошибок формы; Astro check теперь без ошибок.
2. Исправлен JSON import attribute в Playwright suite; все 46 сценариев обнаруживаются.
3. На 320 px длинное «Сдержанность.» создавало 21 px переполнения; скорректирован минимальный кегль и повторно измерены все пять ширин.
4. Отключение всего fieldset блокировало ссылки согласия в Chrome. Теперь блокируются только элементы ввода/submit, а юридические ссылки работают; переход на `/consent/` проверен повторно.
5. Мобильное меню без JS оставлено в обычном потоке, чтобы не закрывать hero.

## Скриншоты

Скриншоты сняты в реальном Chrome; mobile — viewport 375 px в тестовом iframe. Изображения на сайте являются локальными эскизами до передачи финальных фотографий.

![Desktop](screenshots/desktop.jpg)

![Mobile 375](screenshots/mobile-375.jpg)

## Оставшиеся блокеры / review

- Повторить `npx playwright install chromium && npm run test:e2e` в среде с доступом к browser CDN; проверить axe и Lighthouse на итоговом хостинге.
- Реализовать/подключить PHP API по контракту, провести настоящий DB/outbox/SMTP/TG E2E. Клиентский успех не является самостоятельным доказательством сохранения в БД.
- Передать hero и 8 WebP; повторить визуальный review и проверить alt/вес/кроп.
- Согласовать production HTTPS URL, размещение БД/backup в РФ, реквизиты оператора, сроки хранения и процедуру отзыва; затем отдельным PR открыть публичный режим формы.
- Foundation checks не тестирует Astro. Архитектору добавить frontend CI job, не меняя контракт в этом PR.
- Ни frontend PR, ни эти проверки не закрывают требования публичного deployment, презентации конкурентов или приёмки заказчиком.
