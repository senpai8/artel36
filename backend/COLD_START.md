# Холодный запуск, delivery и предложение idempotency — 01.11.2026

## Диагноз Windows

QA 30.10: health 37.24 s, POST 22.25 s, позже 0.01–1.08 s; пять первых HTTP assertions не прошли при timeout=10 s. Это согласуется с очередью запросов в однопоточном PHP dev server, когда клиент прекращает ожидание, а сервер продолжает работу. Однако старый лог не содержит curl errno/TTFB и этапных метрик: точная причина задержек Windows (диск/антивирус/планировщик/proxy/bootstrap) **не установлена**. Нельзя объявлять её устранённой Linux PASS. Health не использует PDO, поэтому crash recovery MariaDB не объясняет самостоятельно 37-секундный health.

Дефект harness подтверждён кодом: TCP accept считался HTTP readiness; процесс мог слушать порт до готовности bootstrap. Теперь SQL SELECT 1 и настоящий health JSON должны пройти перед suite. Readiness имеет отдельный бюджет 60 s, HTTP connect 1 s, полный обычный запрос по-прежнему 10 s. Health-probe ограничен остатком readiness-бюджета, connect=500 ms; проверяется живой дочерний процесс. Интервал повторного опроса не является фиксированной задержкой запуска. SQL connect timeout=5 s: последний SQL probe может завершиться до 5 s после границы 60 s. Неудачная readiness завершает suite FAIL, а не пропускает тесты. Первый POST не прогревается искусственной заявкой: его latency остаётся видимой и ожидание не увеличено.

Пустой TEST_DB_PASSWORD теперь корректно передаётся: fallback только при отсутствии env, а не при пустой строке.

## Безопасные метрики

`ARTEL_TIMINGS=true` и process `APP_ENV=local|test` включают только фиксированные stage names и ms в закрытом error log. Без этого этапные метрики выключены, production ими не открывается. Этапы: autoload, config, pdo_connect, sql_session, rate_sql_commit, lead_sql, lead_commit, response_encode. Harness печатает db_ready, http_ready, connect/TTFB/total/status/curl_errno. Ни payload, ни SQL parameters, ни token/пароль, ни provider response не выводятся. Логи не хранить в public. Не путать время до входа в PHP (proxy/OS/process startup) с измеренным временем кода.

Для локального Windows повторения:
1. Остановить только собственные QA PHP/DB процессы штатно; запускать отдельный datadir с синтетическими данными. Не удалять файлы recovery.
2. Запустить DB и сразу suite с TEST_DB_*; записать timestamp старта процесса и `ready for connections` из закрытого server log. Во время recovery дождаться SELECT 1; не пытаться обходить recovery.
3. Сохранить stdout suite и приватный tests/.runtime log; сравнить первую и последующие метрики каждого этапа. Повторить после полного перезапуска обоих процессов. Перезагрузку ОС и сброс файлового кэша здесь не выполняли.
4. Если health медленный, а autoload/config малы — исследовать PHP startup, filesystem и preview/proxy/OS по локальным profiler/Process Monitor метрикам, не отключая защиту системы. Если PDO медленный — отдельно connect vs session SQL, server recovery/locks; если commit — storage fsync. Нельзя приписывать антивирусу задержки без измерений.
5. HTTP readiness, потративший >15 s, явно означает неприемлемый cold UX, даже если прогретый suite зелёный. Прогрев не является исправлением production latency.

## Idempotency — предложение архитектору и Frontend (НЕ реализовано)

Текущий контракт не гарантирует дедупликацию: timeout после commit оставляет сохранённую заявку; повтор POST создаёт ещё одну. До согласования нельзя автоматически повторять неизвестный результат. Увеличение клиентского timeout не решает проблему.

Предлагается согласованное расширение v1 заголовком `Idempotency-Key` (или новая версия API при обязательности). FE генерирует криптографический UUID один раз на логическую отправку; сохраняет ключ для retry того же неизменённого payload, включая timeout/reload. После подтверждённого успеха или изменения payload — новый ключ. Ключ не строится из телефона/имени. Не хранить ПД в localStorage ради retry.

Backend: отдельная таблица idempotency с UNIQUE(key_hash), HMAC canonical validated payload, lead_id и стабильным ответом/HTTP status. В одной InnoDB-транзакции занять ключ, записать lead и два outbox, сохранить результат. Конкурирующие одинаковые ключи сериализуются unique index/row lock; после commit replay возвращает тот же 201/id без нового lead/outbox. При rollback ключ тоже откатывается. Тот же ключ с другим payload — согласованный 409; bounded lock timeout — retryable ответ без второй записи. Не сохранять в idempotency validation errors/403. Origin, body cap и abuse limits остаются; порядок replay и rate limit согласовать, чтобы безопасный retry не блокировался лимитом новой заявки. TTL (предлагается 24h) и replay после TTL требуют явного продуктового решения: после удаления записи дедупликация больше не гарантируется. Ключ не является авторизацией; публичного GET заявки не добавлять. Не публиковать payload hash; использовать серверный HMAC, а не перебираемый hash телефона.

Acceptance после согласования: два одновременных POST одного ключа → одна lead/два outbox/один id; потеря ответа после commit → тот же id; rollback → последующий retry создаёт одну; changed body → 409; restart/replay/TTL boundary. Ни API-контракт, ни frontend в этом PR не изменены. Предложение адресовано архитектору/Frontend в PR, не отдельным внешним сообщением.

## Реальные каналы и shared hosting

Существующие ProductionNotifier/PHPMailer/bin/outbox.php сохранены. Пошаговый внешний synthetic smoke и обнаружение failed: [NOTIFICATIONS.md](NOTIFICATIONS.md). Для отдельной test DB с ограниченным OUTBOX_MAX_ATTEMPTS=2 повторить отказ до failed, убедиться что третья попытка не отправляется; затем вручную requeue только выбранного события. Внешние SMTP/Telegram **NOT RUN** без credentials. Test doubles не доказывают TLS/auth/inbox; SMTP accepted не равен inbox delivered.

Минимум: PHP 8.2+, pdo_mysql/mbstring/curl/openssl/ctype и стандартные JSON/filter/hash; MySQL 8 либо MariaDB 11.4 с InnoDB, utf8mb4, транзакциями/row locks; TLS CA bundle и правильные часы; исходящий TCP SMTP 465 (SMTPS) или 587 (обязательный STARTTLS), HTTPS 443 api.telegram.org; PHP CLI cron; private каталоги вне document root для src/vendor/.env/contracts; env через панель/сервер или private INI config. SSH, Docker и Composer на хостинге не обязательны: vendor собирается локально, SQL через закрытую панель. Нужен российский web/DB/backup и действующий HTTPS. Конкретный бесплатный тариф **не проверен**.

Безопасная сетевая диагностика из разрешённого CLI хостинга:
- `curl --connect-timeout 5 --max-time 15 --head https://api.telegram.org` проверяет DNS/TCP/TLS без bot token; HTTP ответ сам по себе не проверяет доступ бота.
- `openssl s_client -connect smtp.yandex.ru:465 -servername smtp.yandex.ru -verify_return_error -verify_hostname smtp.yandex.ru` проверяет TLS без аутентификации; 587 требует `-starttls smtp`. Не передавать пароль через shell arguments, не включать debug PHPMailer.
- Затем настоящий smoke только с приватными credentials/согласованными получателями. Не использовать -k, verify_peer=false, туннели или сторонние relay для обхода запрета тарифа.

Нет cron/CLI, private webroot, TLS или исходящих портов — блокер выбранного тарифа. API может сохранять outbox, но доставка/retry не подтверждены. Публичный приём реальных данных остаётся выключенным.

## Фактические измерения Linux

Ubuntu 24.04, PHP 8.3.6. Два последовательных старта DB и новых PHP HTTP-процессов; значения в ms. Это перезапуск сервисов, не ОС/сброс дискового кэша. БД запускались непосредственно перед suite, готовность определял SQL probe.

| Этап | MySQL запуск 1: первый / следующий | MySQL запуск 2: первый / следующий | MariaDB запуск 1: первый / следующий | MariaDB запуск 2: первый / следующий |
|---|---|---|---|---|
| db_ready | 503.968 | 403.008 | 3114.487 | 4716.767 |
| http_ready | 53.264 | 52.141 | 52.651 | 52.168 |
| autoload | 0.618 / 0.502 | 0.485 / 0.349 | 0.596 / 0.329 | 0.515 / 0.335 |
| config | 0.091 / 0.069 | 0.09 / 0.071 | 0.092 / 0.063 | 0.115 / 0.066 |
| pdo_connect | 0.602 / 0.322 | 0.62 / 0.412 | 0.641 / 0.247 | 0.466 / 0.215 |
| sql_session | 0.197 / 0.131 | 0.172 / 0.129 | 0.181 / 0.104 | 0.225 / 0.068 |
| rate_sql_commit | не измерялось в этом прогоне | не измерялось в этом прогоне | 1.795 / 0.844 | 1.536 / 1.048 |
| lead_sql | 1.533 / 0.619 | 1.405 / 0.65 | 0.741 / 1.071 | 0.569 / 3.395 |
| lead_commit | 0.931 / 0.779 | 0.954 / 0.846 | 0.305 / 0.232 | 0.314 / 0.574 |
| response_encode | 0.057 / 0.041 | 0.041 / 0.035 | 0.052 / 0.079 | 0.045 / 0.035 |
| http_request | 11.83 / 4.92 | 11.285 / 6.078 | 5.324 / 4.365 | 4.67 / 7.16 |

Полный suite: MySQL 8.0.46 **36 PASS / 0 FAIL** в обоих стартах; MariaDB 11.4.5 **36 PASS / 0 FAIL** в обоих стартах. После принудительного завершения только собственного изолированного MariaDB-процесса на синтетическом datadir выполнен ещё один старт: server log подтвердил InnoDB crash recovery, SQL readiness **5428.354 ms**, suite **36 PASS / 0 FAIL**. Crash не имитировался на пользовательской/production БД. Проверка lint: **25 файлов PASS**, unit **31/31**. Новые метрики не меняют JSON API.

Команды: `php tests/lint.php`, `php tests/unit.php`, `TEST_DB_PASSWORD='' php tests/integration.php` (пустой пароль только отдельного локального runtime). Фактический бинарник /tmp/artel-runtime/usr/bin/php8.3, PHPRC=/tmp/artel-php, LD_LIBRARY_PATH=/tmp/artel-runtime/usr/lib/x86_64-linux-gnu. Server wrappers /tmp/run-cold.sh и /tmp/run-maria-cold.sh запускали соответствующий mysqld/mariadbd с no-defaults, loopback 3307 и отдельными datadir. Для обычного воспроизведения достаточно своей изолированной MySQL/MariaDB и TEST_DB_* из README; wrappers не являются production-инфраструктурой.

Пять Windows FAIL: новые проверки устраняют ошибочную предпосылку «TCP уже открыт — PHP готов», а errno/connect/TTFB/этапные метрики позволяют доказать либо опровергнуть timeout при повторе. Windows-причина пока **не локализована**: нельзя честно объявить исходные пять FAIL закрытыми на Windows, снизить ожидания или повысить runtime timeout. Если первый POST всё ещё >10 s, тест останется FAIL.
