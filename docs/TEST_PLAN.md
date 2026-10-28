# QA plan — локальный тестировщик

## Подготовка
После merge frontend/backend работа в отдельной ветке/checkout, изолированные env и тестовая MySQL DB. Никаких очисток чужой БД, удаления production volume или публикации секретов. Тесты должны сообщать SHA, ОС, окружение и результат.

## Матрица
- NAV: все меню/якоря, desktop/mobile, клавиатура, Tab/Enter/Esc, логотип к началу, отсутствие битых ссылок, переходы к privacy/consent/terms.
- Форма: 201 + строка leads + outbox, email с тестовой заявкой, Telegram только ID; ошибка DB → 5xx и отсутствие fake-success; ошибка email → заявка сохранена, outbox pending; повтор cron; 422 при неверном consent/version, невалидном телефоне/имени, длинном комментарии; 400 плохой JSON; 415 content-type; 429 flood; 403 другой Origin.
- SQL: SQL injection строки трактуются как данные, не команды; спецсимволы в email экранированы; никакие секреты в response/logs.
- UI: 320/375/768/1024/1440, длинные заголовки, крупные пальцы, отсутствие горизонтального scroll, reduced motion, LCP, CLS, accessibility.
- SEO: view-source содержит реальный H1 и текст, title/description, JSON-LD без ложных Offers/Reviews, sitemap и canonical правильные только на public URL.
- Prod: HTTPS valid, РФ площадка/DB/backup подтверждены, мобильный интернет, сервер не выдает .env/config/SQL, прямой /api/v1/leads работает только POST.
- Legal: три страницы с заполненными реквизитами, отдельная галочка, отказ в приеме реальных данных без согласия.

## Формат отчета
Файл docs/qa/YYYY-MM-DD-<os>.md: ветка/SHA, команды, результаты (passed/failed/not run), screenshots без реальных ПД, блокеры и конкретные шаги воспроизведения. Критические блокеры не скрывать.
