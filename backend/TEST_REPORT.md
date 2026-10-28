# Backend test report — 28.10.2026

Репозиторий: `senpai8/artel36`. Ветка: `feature/backend-leads`.
База ветки: `main` → `dafa00edc4abdd891b044cfc821ed56da6703680` (проверена повторно перед подготовкой PR).
Итоговый SHA изменений указан в Pull Request: сам этот отчёт входит в тот же набор изменений.

## Среда и выполненные команды

Ubuntu 24.04, PHP CLI **8.3.6**, настоящий MySQL **8.0.46-0ubuntu0.24.04.3**, InnoDB, utf8mb4, PDO с native prepared statements. PHPMailer **7.1.1** установлен Composer из lock-файла. Никаких production БД, настоящих контактов или внешних credentials не использовалось.

В исходной среде PHP/MySQL/Docker отсутствовали. Пакеты Ubuntu скачаны и распакованы в `/tmp/artel-runtime` без изменения production-среды. MySQL и PHP-тест запускались в одном изолированном окружении. MySQL использовал локальный TCP 3307 и отдельный datadir `/tmp/artel-mysql-tests`; Unix socket отключён, поскольку среда не разрешает его создание. Это обычный сервер MySQL, **не SQLite и не подмена PDO**.

Команды из `backend/` (в тестовой среде бинарник `php` — `/tmp/artel-runtime/usr/bin/php8.3`, Composer — PHP-скрипт `/tmp/artel-runtime/usr/bin/composer`):

```bash
export LD_LIBRARY_PATH=/tmp/artel-runtime/usr/lib/x86_64-linux-gnu
export PHPRC=/tmp/artel-php
/tmp/artel-runtime/usr/bin/php8.3 /tmp/artel-runtime/usr/bin/composer install --no-interaction --prefer-dist
/tmp/artel-runtime/usr/bin/php8.3 tests/lint.php
/tmp/artel-runtime/usr/bin/php8.3 tests/unit.php
/tmp/artel-runtime/usr/bin/php8.3 tests/integration.php
/tmp/artel-runtime/usr/bin/php8.3 /tmp/artel-runtime/usr/bin/composer validate --strict
/tmp/artel-runtime/usr/bin/php8.3 /tmp/artel-runtime/usr/bin/composer check-platform-reqs
/tmp/artel-runtime/usr/bin/php8.3 /tmp/artel-runtime/usr/bin/composer audit --no-interaction
/tmp/artel-runtime/usr/bin/php8.3 /tmp/artel-runtime/usr/bin/composer install --no-dev --prefer-dist --optimize-autoloader --no-interaction
git diff --check
```

Для интеграции обёртка `/tmp/run-artel-tests.sh` запускала MySQL, ожидала готовность и затем выполняла указанную `tests/integration.php`; после тестов останавливала сервер. Воспроизводимая замена этой специфичной для среды обёртки — `docker compose up -d --wait` и `composer test:integration`, описанные в README. Сам Docker в этой сессии **не запускался**.

## Итог

| Проверка | Результат |
| --- | --- |
| PHP lint | **23 файла PASS** |
| Unit | **31 PASS, 0 FAIL** |
| HTTP/MySQL integration | **35 PASS, 0 FAIL** |
| Composer validate --strict | PASS |
| Composer check-platform-reqs | PASS для PHP 8.3.6 и всех runtime extensions |
| Composer audit | На момент выполнения известных security advisories не обнаружено |
| Production dependency installation, optimized autoloader | PASS |
| git diff --check | PASS |

Первый интеграционный прогон выявил четыре ошибки **тестового HTTP-клиента**: он добавлял второй Origin/Content-Type вместо замены заголовка. Исправлен helper, после чего негативные случаи действительно отправляют нужный заголовок и проходят. Начальные попытки запуска MySQL без разрешённого транспорта не считались успешно выполненной интеграцией. Итоговая таблица отражает финальный прогон после исправлений.

## Что доказано тестами

- Unit: все 8 slug, null/необязательные поля, Unicode codepoints и границы длины, типы полей, диапазон цифр телефона, управляющие символы, строгое согласие/версия, unknown fields, honeypot, 1000 различных UUID v4, Origin/Referer, HTTPS/local-only HTTP, отсутствие доверия к proxy headers, закрытый intake, чтение private env и приоритет process env.
- Email HTML экранирует `<script>`/`<img>`; текстовая часть содержит синтетическую заявку. Telegram message точно равен фиксированному типу события, случайному UUID и UTC-времени — клиентских полей нет.
- Настоящий HTTP `201` возвращается вместе с существующей строкой MySQL и **ровно двумя** pending outbox-событиями. Сохраняются версия/время согласия и Unicode/emoji. Проверены JSON headers/no-store/request ID и отсутствие CORS.
- HTTP `400`: malformed/deep JSON, invalid UTF-8, oversize; 8192 байта принимаются, 8193 отклоняются, Content-Length тоже проверяется.
- `415`, `422`, `403`, `404`, `405`: неправильный Content-Type/Content-Encoding, неверные consent/version/slug, неизвестный payment, длинный message, honeypot, внешний/отсутствующий/неправильный Origin, cross-site metadata, неверный метод; private-пути недоступны через тестовый document root/router.
- SQL-инъекция сохраняется буквальной строкой; таблицы сохраняются. Принудительная SQL-ошибка при **второй** outbox-вставке откатывает заявку и первую вставку; HTTP 503, никаких частичных записей.
- Недоступный DB-порт даёт 503 без fake-success; health не раскрывает детали подключения.
- Rate limit сохраняется после перезапуска PHP, выдаёт 429/Retry-After, X-Forwarded-For не меняет ключ. 10 конкурирующих PHP-процессов при лимите 3 дают **ровно 3 × 201 и 7 × 429**.
- Искусственный отказ обоих каналов оставляет leads и pending-события с backoff; преждевременного retry нет; после наступления due успешный тестовый transport переводит их в sent; sent повторно не захватываются.
- Активная lease не захватывается повторно; просроченная восстанавливается; старый token не может завершить/перезаписать новую попытку. Исчерпание попыток при ошибке и после crash переводит событие в failed без бесконечных повторов.
- Ограничение batch и **4 конкурентных worker-процесса**: 20 событий доставлены тестовым transport по одному разу в штатном сценарии.
- Production adapters отклоняют отсутствующие credentials; настоящий PHPMailer корректно обрабатывает отказ локального SMTP TCP-порта. Это **не** доказательство внешней доставки.
- Очистка rate-limit записей, отсутствие полей заявки/SQL-ошибок в application logs. Миграция foundation → lease schema сохраняет строки; повторный CLI migration проходит.

## Не проверено / ограничения

1. **NOT TESTED:** доставка через реальную российскую SMTP-инфраструктуру и Telegram Bot API. Credentials не предоставлены. Retry-тесты используют `Notifier`-дублёры только в `tests/`; production-код отправляет через PHPMailer/cURL и не имеет режима fake-success. Успешная SMTP/TLS authentication и внешний Telegram ACK пока не проверены.
2. **NOT TESTED:** выбранный российский хостинг, HTTPS-сертификат, исходящие порты, cron, PHP-FPM/Apache rewrite/PATH_INFO, размещение БД/backup. На shared-hosting требуется отдельный smoke-test по README. Бесплатный тариф не объявляется подтверждённым.
3. **NOT TESTED:** Windows/macOS исполнение, PHP 8.2 runtime и MariaDB. Для них подготовлены инструкции/совместимый код; фактические результаты выше относятся к Linux/PHP 8.3/MySQL 8.0. Docker Compose не запускался в этой среде.
4. **NOT TESTED:** браузерная форма/полный frontend E2E и реальные письма в inbox. Frontend/контракты/workflows не изменялись. Текущий Foundation CI проверяет документы/JSON, а не эти backend runtime-тесты; результаты GitHub CI указаны отдельно в PR.
5. Повторы ограничены. Если провайдер принял сообщение, а ACK/фиксация sent потеряны, возможны дубли. После лимита попыток failed-события требуют оператора; данные не удаляются. Клиентский повтор POST также может создать новую заявку: idempotency key не входит в контракт.
6. Без cron автоматическая доставка и очистка старых rate-limit ключей не обеспечены; без исходящих SMTP/HTTPS уведомления не доставятся. Нужен подходящий тариф, публичный worker не добавлен.
7. Приём по умолчанию закрыт. До публичного включения нужны реальные сведения об операторе, согласованные политика/согласие v1, подтверждённая локализация и HTTPS, срок хранения/удаления и проверка восстановления backup. Конфигурационные флаги — явное подтверждение оператора, а не автоматическая юридическая/географическая проверка.
8. Fixed-window limit допускает пограничный burst; общий NAT разделяет лимит. За reverse proxy `REMOTE_ADDR` может быть адресом proxy: необходима согласованная server-side настройка, нельзя просто начать доверять клиентскому XFF.

## Перед merge / запуском

Архитектору: review только `backend/**`, подключить отдельным изменением backend-тесты к общему CI, согласовать production routing/окружение с frontend. Затем выполнить внешнюю приёмку с синтетическими данными: HTTP 201 → MySQL → SMTP → Telegram, отказ SMTP → pending → восстановление → sent. PR самостоятельно не объединяется.
