# Backend АРТЕЛЬ 36

PHP 8.2+ / PDO / MySQL, без постоянного worker-процесса. Ответ `201` означает, что заявка **и два уведомления** закоммичены в MySQL. Отправка уведомлений выполняется отдельно через CLI; успешный HTTP-ответ не обещает доставку письма.

Нормативные документы: [`../docs/API_CONTRACT.md`](../docs/API_CONTRACT.md), [`../contracts/lead-request.schema.json`](../contracts/lead-request.schema.json). Frontend, общие контракты и workflows не изменены.

## Состав и зависимости

- `public/api/v1/index.php` — единственный публичный PHP-файл; `.htaccess` маршрутизирует `/api/v1/health` и `/api/v1/leads`.
- `src/` — валидация, HTTP, PDO, ограничение запросов, outbox и адаптеры SMTP/Telegram.
- `bin/migrate.php`, `bin/outbox.php` — только CLI, не размещать в webroot.
- `database/schema.sql` — чистая установка; `database/migrations/001_outbox_leases.sql` — обновление схемы foundation.
- `tests/` — unit, HTTP/MySQL integration и тестовые процессы конкурентного доступа.
- `composer.lock` фиксирует PHPMailer. На production нужен `vendor/`, подготовленный локально.

Нужны PHP CLI и расширения `pdo_mysql`, `mbstring`, `curl`, `openssl` (а также стандартные JSON/filter/hash/ctype), Composer 2, MySQL 8 с InnoDB и utf8mb4. PHP и MySQL не требуют Docker на production. Используемый SQL не требует `SKIP LOCKED`; MariaDB предусмотрена архитектурой, но в этом PR на ней тесты **не выполнялись**.

## Безопасный локальный запуск

Для локальной БД можно использовать Docker Desktop (Windows/macOS) с Linux containers, либо установленный MySQL. Пароли в `compose.yaml` — исключительно демонстрационные локальные пароли. Порт MySQL привязан к loopback. Не публиковать этот Compose в интернете.

### Windows / PowerShell

Установить PHP 8.2+ и Composer; добавить `php` в PATH, включить перечисленные расширения в активном `php.ini` (`php --ini`, `php -m`). Запустить Docker Desktop. Из корня клона:

```powershell
cd backend
docker compose up -d --wait
composer install
Copy-Item .env.example .env
php -r 'echo bin2hex(random_bytes(32)), PHP_EOL;'
```

В приватном `backend/.env` задать параметры из таблицы ниже и вставить сгенерированный секрет. Затем:

```powershell
php bin/migrate.php
php -S 127.0.0.1:8080 -t public router.php
```

В другом PowerShell из `backend/`:

```powershell
Invoke-RestMethod http://localhost:8080/api/v1/health
$body = Get-Content -Raw -Encoding UTF8 tests/request.json
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/v1/leads `
  -ContentType 'application/json' -Headers @{Origin='http://localhost:8080'} `
  -Body ([System.Text.Encoding]::UTF8.GetBytes($body))
```

### macOS / Terminal

Установить PHP 8.2+ и Composer (например, через Homebrew), Docker Desktop либо MySQL. Проверить `php -v`, `php -m`, `composer --version`. Из корня клона:

```bash
cd backend
docker compose up -d --wait
composer install
cp .env.example .env
php -r 'echo bin2hex(random_bytes(32)), PHP_EOL;'
```

Заполнить `.env`, затем:

```bash
php bin/migrate.php
php -S 127.0.0.1:8080 -t public router.php
```

Из второго терминала в `backend/`:

```bash
curl -i http://localhost:8080/api/v1/health
curl -i http://localhost:8080/api/v1/leads \
  -H 'Origin: http://localhost:8080' \
  -H 'Content-Type: application/json' \
  --data-binary @tests/request.json
```

### Значения `.env` для локального Compose

| Ключ | Значение |
| --- | --- |
| `APP_ENV` | `local` |
| `APP_ORIGIN` | `http://localhost:8080` (без завершающего `/`) |
| `LEADS_ENABLED` | `true`, только синтетические тестовые данные |
| `DB_HOST` / `DB_PORT` | `127.0.0.1` / `3307` |
| `DB_NAME` / `DB_USER` | `artel36` / `artel36` |
| `DB_PASSWORD` | `local_dev_only` |
| `RATE_LIMIT_SECRET` | результат `random_bytes(32)`, минимум 32 символа |

Файл читается как INI (`INI_SCANNER_RAW`), строки с паролями заключать в двойные кавычки; корректно экранировать кавычки. Для сложных секретов предпочтительнее серверные переменные окружения. Переменные процесса имеют приоритет над `.env`; `ARTEL_ENV_FILE` позволяет выбрать другой абсолютный путь. Файл и все секреты всегда вне document root и вне Git. Не пользоваться корневым `.env.example`: полный backend-пример находится рядом с этим README.

Локальный HTTP разрешён только при `APP_ENV=local/test`, loopback-клиенте и loopback-адресе `APP_ORIGIN`. Это не режим публичного демонстрационного сервера. Для интеграции с Astro нужен общий origin в настройках веб-сервера/локального proxy, согласованный с frontend; API не разрешает произвольный CORS. Встроенный PHP-сервер здесь проверяет API, а не frontend-сборку.

## Автоматические проверки

```bash
composer validate --strict
composer lint
composer test:unit
composer audit
```

Интеграция требует **отдельного локального MySQL**, не production. Тест сам создаёт случайную `artel36_test_<hex>` и удаляет только её в `finally`; существующая `artel36` не очищается. У тестового пользователя нужны CREATE/DROP DATABASE, CREATE/ALTER/TRIGGER и DML в тестовых БД. По умолчанию используются локальный порт 3307, root и пароль `local_test_only` из Compose. Можно явно задать:

```powershell
# PowerShell
$env:TEST_DB_HOST='127.0.0.1'
$env:TEST_DB_PORT='3307'
$env:TEST_DB_USER='root'
$env:TEST_DB_PASSWORD='local_test_only'
composer test:integration
```

```bash
# macOS/Linux
TEST_DB_HOST=127.0.0.1 TEST_DB_PORT=3307 TEST_DB_USER=root \
  TEST_DB_PASSWORD=local_test_only composer test:integration
```

Интеграционный тест самостоятельно запускает PHP HTTP-сервер на случайном loopback-порту и несколько CLI-процессов. Нужны разрешённые `proc_open` и локальные TCP-соединения; это требования **тестов**, не API. Используются только вымышленные имя и номер из зарезервированного NANP диапазона 555-01xx. Внешние уведомления заменяются тестовым `Notifier`; production-код не содержит флага для фиктивной успешной отправки.

`tests/.runtime/` содержит игнорируемые Git локальные логи тестового сервера. В них нет тел заявок; служебный журнал встроенного PHP-сервера может содержать loopback IP. После жёсткого убийства теста `finally` не гарантирован: проверить оставшиеся `artel36_test_*` и удалять только собственные тестовые БД.

Фактически выполненные проверки и ограничения: [`TEST_REPORT.md`](TEST_REPORT.md). Инструкции Windows/macOS подготовлены; в этой сессии проверялся Linux.

## Поведение HTTP и защита

- `GET /api/v1/health` → только `200 {"status":"ok"}`. Это liveness, не проверка БД или доставки. На production также требуется HTTPS.
- `POST /api/v1/leads` → `201` только после `COMMIT` заявки и двух строк outbox.
- `400`: невалидный JSON/UTF-8/глубина или тело >8192 байт. Oversize использует существующий контрактный 400, не вводит новый статус 413.
- `415`: Content-Type не `application/json` либо задан Content-Encoding. UTF-8 проверяется JSON-декодером; тип с параметрами принимается.
- `422`: ошибки полей, строгого `consent=true`, версии `v1`, honeypot, неизвестные поля. Имена неизвестных полей не отражаются в ответе.
- `403`: неверный/отсутствующий Origin и Referer, cross-site Fetch metadata, небезопасный transport.
- `429` с `Retry-After`: превышение лимита. `500/503`: ошибка без подтверждения записи либо приём отключён. `404/405` для неизвестных маршрутов/методов; OPTIONS не открывает CORS.

Имя 2–80 Unicode codepoints, комментарий ≤1000; телефон 7–24 символа по схеме и 7–15 цифр, без управляющих символов. Пробельное имя, NUL в комментарии и управляющие символы в имени отклоняются. Входные строки сохраняются как данные, SQL — только подготовленные запросы. HTML экранируется в письме. Это синтаксическая проверка телефона, не проверка принадлежности номера.

Origin сравнивается с настроенным `APP_ORIGIN`, а не с присланным Host. Если Origin присутствует, Referer не может его переопределить. При отсутствии Origin разрешается только Referer с тем же origin. JSON, отсутствие CORS и проверка Origin/Referer закрывают отправку с чужого сайта; отдельная cookie-сессия/CSRF-токен не нужны для этого публичного same-origin endpoint. Боты могут подделать Origin, поэтому отдельно применяются rate limit и honeypot.

Лимит по умолчанию — 5 попыток JSON за 600 секунд для `REMOTE_ADDR`; HMAC-SHA256 включает IP и номер временного окна. Исходный IP в БД не хранится. `X-Forwarded-For` игнорируется. Ошибки валидации расходуют лимит, невалидные Origin/Content-Type/oversize отвергаются до доступа к БД. Счётчик атомарный и сохраняется после рестарта. Это fixed-window limiter: на границе окон возможно до двух лимитов подряд; NAT делит лимит между посетителями. Это не защита от распределённого DDoS. Размер тела дополнительно ограничить настройками хостинга, оставив не менее 8KiB для контрактного запроса.

Логи приложения: случайный request ID, HTTP-статус, UTC-время, длительность. Исключения, токены, полные поля заявки и тексты ответов провайдеров не записываются. Настройки access/error/general/slow-query логов самого хостера — отдельная зона контроля: не включать запись тел запросов, DB parameters и SMTP debug.

## Очередь и доставка

`leads` и обе строки `notification_outbox` записываются в одной InnoDB-транзакции. Outbox хранит FK и служебное состояние, без копии персональных полей.

1. `pending` с наступившим `next_attempt_at` захватывается через `SELECT … FOR UPDATE` в короткой транзакции.
2. Состояние становится `sending`, увеличивается `attempts`, присваиваются случайный `lease_token` и `lease_until`.
3. Сеть вызывается после commit захвата; SMTP/Telegram не блокируют intake.
4. ACK → `sent`; ошибка → `pending` с exponential backoff и jitter 0–30 секунд; после лимита → `failed`.
5. Просроченный `sending` может быть захвачен снова. Старый worker не может изменить состояние после нового захвата: проверяется token. Исчерпанная lease-задача становится `failed` без очередной отправки.

По умолчанию: batch 20 (1–100), максимум 8 попыток (1–20), backoff от 60 секунд до 24 часов плюс jitter, lease 900 секунд (900–3600). SMTP connect/read timeout 10 секунд и command Timelimit 10 секунд, Telegram total timeout 15 секунд. Lease выбран существенно длиннее обычной попытки; если процесс зависнет сверх lease, параллельная отправка всё же возможна. Для медленного тарифа уменьшить batch и согласовать лимит времени CLI. Каждый запуск также удаляет не более 500 истёкших rate-limit строк.

Гарантия доставки — **at-least-once с ограниченным числом автоматических попыток**, не exactly-once. После успешной отправки и потери ACK/ошибки записи `sent` возможен дубль. Стабильный email Message-ID помогает получателю, но не гарантирует дедупликацию. Telegram не предоставляет используемого здесь idempotency key. После исчерпания попыток заявка и `failed` остаются в MySQL для оператора; автоматических бесконечных повторов нет.

Email: PHPMailer, обязательные SMTP auth и SMTPS (465 по умолчанию) либо STARTTLS (обычно 587), проверка сертификата включена. Имя/телефон/товар/комментарий/версия и время согласия находятся в HTML с escaping и в текстовой части. Пользовательские строки не попадают в заголовки. Заполнить `SMTP_HOST`, `SMTP_PORT`, `SMTP_ENCRYPTION=smtps|starttls`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `NOTIFY_TO`. `SMTP_RU_CONFIRMED=true` выставляется **после** подтверждения российской инфраструктуры/получателя; это операторское подтверждение, не автоматическое определение страны по домену.

Telegram: HTTPS только к `api.telegram.org`, без redirect, с проверкой сертификата и таймаутами. Настроить `TELEGRAM_BOT_TOKEN` и числовой `TELEGRAM_CHAT_ID`. Текст содержит исключительно `<random UUID> <UTC timestamp>`. Имени, телефона, комментария, товара, IP и URL посетителя нет. Chat ID — заранее заданный получатель, не поле заявки.

```bash
php bin/outbox.php
```

Вывод содержит только агрегаты и время. Exit code: 0 — запуск завершён без ошибок доставки (включая пустую очередь), 2 — были отложенные/исчерпанные попытки или потеря lease, 1 — ошибка конфигурации/БД/исполнения. `sent` означает ACK провайдера; SMTP acceptance не доказывает попадание в inbox.

Проверка состояния в приватной панели БД, без выгрузки заявок:

```sql
SELECT channel, state, COUNT(*) AS jobs,
       MIN(created_at) AS oldest_created_at, MAX(attempts) AS max_attempts
FROM notification_outbox GROUP BY channel, state;
```

После устранения причины оператор может **осознанно** повторно поставить одну failed-задачу по её внутреннему ID. Это отдельный новый цикл попыток; возможный дубль нужно учитывать. Не выполнять массовую переотправку без проверки.

```sql
-- Replace 123 with the reviewed outbox ID in the private DB panel.
UPDATE notification_outbox
SET state = 'pending', attempts = 0, next_attempt_at = UTC_TIMESTAMP(6),
    last_error_code = NULL, lease_token = NULL, lease_until = NULL
WHERE id = 123 AND state = 'failed';
```

## Размещение без SSH/Composer/Docker на хостинге

Конкретный бесплатный российский тариф в этом PR не проверен. Сначала подтвердить у хостера PHP 8.2+ и расширения, InnoDB/utf8mb4, действующий HTTPS, местонахождение сайта/БД/резервных копий в РФ, исходящий SMTP/TLS и HTTPS:443 к Telegram, **CLI cron**, возможность разместить private-код вне webroot. Если это невозможно, выбранный тариф не закрывает требования.

1. Локально выполнить `composer install --no-dev --prefer-dist --optimize-autoloader`, lint и тесты. Перед загрузкой проверить PHP-совместимость на версии хостинга (`composer check-platform-reqs` при наличии CLI); `vendor/` отправлять вместе с кодом через защищённый канал панели/FTPS/SFTP.
2. Подготовить каталоги (названия условные):

   ```text
   /home/account/private/backend/     src/, bin/, vendor/, bootstrap.php, .env
   /home/account/private/contracts/   lead-request.schema.json, products.json
   /home/account/public_html/         статическая Astro-сборка
   /home/account/public_html/api/v1/   index.php, .htaccess
   ```

   JSON-контракты копировать из того же commit **без изменений**. SQL/тесты/Compose/документация на сервере не нужны; если загружаются, только в private.
3. В панели окружения задать `ARTEL_BACKEND_ROOT=/home/account/private/backend`. Если панель не умеет задавать env, добавить в приватную конфигурацию виртуального хоста/поддерживаемый `.htaccess` `SetEnv ARTEL_BACKEND_ROOT /home/account/private/backend`. Альтернатива — в **развёрнутой копии** публичного index.php заменить default-путь `$root` на абсолютный путь к private/backend (это путь, не секрет). Никогда не решать проблему переносом `src/vendor/.env` в public_html.
4. Создать MySQL БД и пользователя через панель. Через phpMyAdmin импортировать `database/schema.sql` для новой БД. Для уже существующей foundation-схемы выполнить **однократно** `database/migrations/001_outbox_leases.sql`, остановив cron на время изменения. Не импортировать обе схемы в новую БД. При наличии локального/host CLI `php bin/migrate.php` выполняет эти действия с проверкой наличия столбца; проверен повторный запуск. DDL требует отдельной миграционной учётной записи. Runtime нужны SELECT/INSERT/UPDATE для leads/outbox/rate limits и DELETE для очистки rate limits; не выдавать DROP/ALTER/FILE.
5. Создать private `.env`; права только владельцу/процессу PHP (обычно 0600 или согласованная закрытая группа 0640). `APP_ENV=production`, `APP_ORIGIN=https://точный-хост`, новый HMAC secret, корректные DB и каналы уведомления. По умолчанию `LEADS_ENABLED=false`.
6. Настроить HTTPS на веб-сервере, проверить сертификат с другого устройства. Приложение не доверяет `X-Forwarded-Proto`; при TLS termination хостер должен безопасно выставлять серверный `HTTPS=on` только для проверенного HTTPS-трафика. HTTP API отклоняется 403, HSTS включать в сервере после проверки домена/сертификата.
7. Перед публичным включением подтвердить оператора/политику/отдельное согласие v1, российское хранение/backup, срок удаления, допустимость SMTP. Только затем `OPERATOR_READY=true`, `RU_STORAGE_CONFIRMED=true`, `LEADS_ENABLED=true`. Флаги не заменяют эти действия и не проверяют документы автоматически. Пока реквизитов нет — публичная отправка остаётся 503 без записи.
8. Apache 2.4 с mod_rewrite: `.htaccess` в `api/v1` обслуживает канонические маршруты. При запрете `Options`/`DirectoryIndex` перенести соответствующие правила в панель по инструкции хостера; нужен запрет directory listing. При отсутствии rewrite и разрешённом PATH_INFO доступны `/api/v1/index.php/health` и `/api/v1/index.php/leads` с теми же проверками. Это диагностический альтернативный маршрут; **не менять контракт/URL frontend** самостоятельно. Для полного совместимого deploy хостер должен настроить канонический `/api/v1/leads` (Apache rewrite или FastCGI route). Если PATH_INFO и rewrite недоступны, это блокер тарифа, не повод менять контракт.
9. В панели cron каждые 1–5 минут запускать, например: `/usr/bin/php /home/account/private/backend/bin/outbox.php`. При использовании отдельного env-файла задать `ARTEL_ENV_FILE` в окружении cron. Проверить именно PHP CLI 8.2+ и расширения, путь отличается между хостерами. При нормальной работе cron может пересекаться: захваты защищены транзакциями. Направить агрегатные логи в закрытый файл с ротацией, контролировать `failed`, старые `pending/sending` и exit codes.
10. Проверить HTTP 201 → MySQL → оба канала с синтетической заявкой, затем отключить SMTP, проверить pending и повтор после восстановления. Проверить 403/415/422/429, HTTP 403, недоступность config/sql/vendor/bin, mobile HTTPS. Только внешний тест доказывает доставку с конкретного тарифа.

Если cron отсутствует, API продолжает безопасно сохранять заявку/outbox, но автоматическая доставка и повторы **не обеспечены**. Возможен ручной CLI-запуск, если панель его предоставляет; без него нужен другой подходящий тариф/согласованное архитектурное решение. Публичного worker endpoint нет. Если SMTP/HTTPS запрещены — записи сохраняются до лимита повторов, затем остаются `failed`. Переноса заявок на иностранные worker-сервисы нет.

Хранение/резервирование/удаление: перед реальными данными определить срок в политике и настроить закрытый процесс удаления leads (outbox удаляется FK CASCADE), резервных копий и системных логов. Автоматическое удаление заявок по выдуманному сроку здесь намеренно не включено. HMAC-ключи тоже считать потенциально персональными; истёкшие ключи удаляет worker, при отсутствии cron нужна отдельная закрытая очистка. Backup проверить восстановлением на закрытой российской площадке.

## Для архитектора

Предлагается отдельная общая правка CI: PHP lint + unit и MySQL service integration по командам этого README, затем итоговое frontend → API → external notification QA. `.github/**` и `PROJECT_STATUS.md` этот backend PR не меняет. Фронтенд должен показывать контрактное «Заявка сохранена», а не «Письмо доставлено». Повтор POST после потери HTTP-ответа может создать ещё одну заявку: idempotency key отсутствует в текущем контракте; его добавление требует согласованного изменения контракта.

## Исправления после Windows QA 29.10.2026

Актуальные настройки frontend proxy, Telegram и SMTP: [NOTIFICATIONS.md](NOTIFICATIONS.md). Результаты MySQL 8 / MariaDB 11.4: [QA_2026-10-29.md](QA_2026-10-29.md). Каждый worker-проход использует возрастающий ID-курсор: повтор той же задачи возможен только в последующем проходе. Это не отменяет lease и at-least-once семантику.

Диагностика холодного запуска и предложение идемпотентности: [COLD_START.md](COLD_START.md). Внешняя доставка остаётся отдельной проверкой.
