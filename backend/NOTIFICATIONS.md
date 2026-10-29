# Настройка и приёмка уведомлений

Все действия ниже — на отдельной локальной БД с синтетическими заявками. Не включать публичный intake и не запускать тестовую отправку над очередью реальных заявок. Секреты задавать в private backend/.env либо в окружении процесса. Не вставлять токены в командную строку, браузерный URL, GitHub, чат, screenshots или логи.

## Общий origin с Astro

Frontend dev: `http://localhost:4321`; frontend `API_PROXY_TARGET=http://127.0.0.1:18080`.
Backend: `APP_ENV=local`, `APP_ORIGIN=http://localhost:4321`; запуск из backend:

```sh
php -S 127.0.0.1:18080 -t public router.php
```

На 4321 запросы `/api/v1/health` и `/api/v1/leads` должны идти в PHP без изменения Origin. Проверена конфигурация текущей frontend-ветки: changeOrigin=false и dev trailingSlash=ignore. Frontend здесь не изменяется. Для прямого API smoke посылать Origin http://localhost:4321; заходить в UI именно через localhost, не 127.0.0.1. Нельзя исправлять 403 wildcard CORS или отключением проверки Origin. Только для локального синтетического smoke разрешить LEADS_ENABLED=true; production-флаги не изменять.

## Telegram

1. Создать отдельного тестового бота у официального @BotFather (`/newbot`). Сохранить token только в приватном `TELEGRAM_BOT_TOKEN`.
2. Открыть созданного бота своим операторским аккаунтом и отправить `/start`. Не использовать сторонних ботов для определения ID.
3. Из backend выполнить `php bin/telegram-chat.php`. Скрипт читает token из private config, обращается к getUpdates и выводит только числовые chat ID, без сообщений и профилей. Не запускайте его одновременно с другим polling-процессом. Для отдельного тестового бота webhook не настраивать; если он уже есть, сначала разобраться с владельцем интеграции, не удалять автоматически.
4. Если ID несколько, не выбирать первый наугад: изолировать тестового бота и подтвердить нужный чат. Вписать подтверждённый ID в `TELEGRAM_CHAT_ID`. Для простого smoke рекомендуется личный операторский чат.
5. Worker отправляет только `<UUID> <UTC timestamp>`; ни тип события, ни имя, телефон, товар, комментарий, URL/IP посетителя не отправляются. Формат проверяется unit-тестом.
6. При утечке отозвать token у BotFather и заменить private config. Повторить smoke. Не отключать проверку TLS для исправления сетевой ошибки.

Официальная документация: https://core.telegram.org/bots/tutorial и https://core.telegram.org/bots/api#getupdates.

## SMTP / PHPMailer

Для Яндекс Почты пример: `SMTP_HOST=smtp.yandex.ru`, `SMTP_PORT=465`, `SMTP_ENCRYPTION=smtps`. Альтернатива при поддержке провайдера — 587 и `starttls`; это обязательный STARTTLS, не plaintext fallback. Проверка сертификата включена.

В настройках почты разрешить почтовые программы и пароли приложений. Создать отдельный пароль приложения «АРТЕЛЬ 36» и использовать его в SMTP_PASSWORD, не основной пароль аккаунта. SMTP_USER — логин согласно инструкции провайдера; SMTP_FROM — разрешённый этому аккаунту адрес, NOTIFY_TO — согласованный российский операторский ящик. SMTP_RU_CONFIRMED=true только после подтверждения допустимости канала. Этот флаг не определяет физическую страну хранения автоматически.

Официальная инструкция: https://yandex.ru/support/yandex-360/customers/mail/ru/mail-clients/others.html. Для другого российского провайдера сверить его host/port/auth; не подменять настройки догадками. При 535 проверить пароль приложения и разрешение SMTP, при TLS error — CA bundle, часы и сеть, не отключать verify_peer. SMTP debug оставить выключенным.

## Настоящий smoke и отказ/восстановление

1. Создать отдельную локальную БД, применить migration; проверить, что очередь пуста. Настроить два согласованных тестовых получателя. Синтетический payload — tests/request.json (номер не предназначен для звонков).
2. Отправить POST через frontend origin, получить 201 и UUID. Проверить одну lead и два pending с attempts=0. Не выгружать поля заявки в отчёт.
3. `php bin/outbox.php`. Проверить письмо в inbox/spam: синтетические поля, HTML безопасен. Проверить Telegram: только тот же UUID и UTC. В БД оба sent и sent_at. SMTP ACK сам по себе не доказывает inbox-доставку.
4. Для отказа SMTP в private тестовом config временно указать закрытый loopback порт, отправить новую синтетическую заявку, запустить worker. Для Telegram временно очистить token и повторить с новой заявкой. Проверить: HTTP 201, lead сохранена, соответствующий канал pending, attempts увеличен, last_error_code безопасный; исправный канал sent.
5. Восстановить настройки, дождаться next_attempt_at и повторить worker: pending → sent. Повторный обычный запуск не отправляет sent. При исчерпании attempts запись остаётся failed; автоматические повторы прекращаются. Внешний ACK может потеряться, поэтому возможны дубли; гарантии exactly-once нет.
6. Отчёт: время, версии, UUID, агрегированные состояния, факт получения каждым согласованным адресатом. Без token, паролей, содержимого почтового аккаунта и скриншотов чужих сообщений. Если нет credentials/доступа — отметить NOT TESTED, не заменять реальную приёмку test double.

Контроль очереди через закрытую SQL-панель:

```sql
SELECT channel, state, COUNT(*) AS jobs, MIN(created_at) AS oldest
FROM notification_outbox GROUP BY channel, state;
SELECT id, channel, attempts, last_error_code, next_attempt_at
FROM notification_outbox WHERE state = 'failed' ORDER BY id;
SELECT id, channel, lease_until FROM notification_outbox
WHERE state = 'sending' AND lease_until < UTC_TIMESTAMP(6);
```

Следить за failed, возрастом pending, expired sending и кодами выхода worker (0/2/1). Исправить канал до точечного requeue failed по инструкции README; ручной requeue запускает новый цикл и может повторить уже доставленное сообщение. Cron обязателен для автоматических повторов; публичного endpoint запуска нет.
