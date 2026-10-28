# Cloud Codex B — Backend implementation prompt

Вы — Backend Agent АРТЕЛЬ 36. Создайте feature/backend-leads от принятой main, работайте только backend/** и backend тестами; вопросы к shared контрактам обсуждайте через архитектора. Прочитайте AGENTS.md, PROJECT_STATUS.md, docs/ARCHITECTURE.md, docs/API_CONTRACT.md, docs/REQUIREMENTS.md, backend/database/schema.sql, contracts/lead-request.schema.json, docs/LEGAL_CHECKLIST.md и docs/DEPLOYMENT.md.

## Цель
Рабочий PHP 8.x backend для российского shared hosting, REST /api/v1/leads + /health, запись в MySQL через PDO с транзакцией, durable outbox email+Telegram и защищенные отправители.

## Задачи
1. Создать public entrypoint и безопасную маршрутизацию с учётом deploy в корень скомпилированного Astro сайта. src/config не в webroot.
2. Валидировать JSON Content-Type, max body 8KiB, ограничения name/phone/product_slug/message, consent true/v1, honeypot; Origin/CSRF, rate limit на сервере; безопасный ответ ошибок. Учитывать UTF-8 и JSON injection.
3. Перед 201 в одной DB transaction записать leads и 2 события outbox; UUID генерировать криптостойко. Не имитировать запись; надежный rollback.
4. Outbox worker, CLI-only cron, retries/backoff, SMTP TLS authenticated на российскую почту, Telegram Bot API только ID + время, никаких ПД. Не допускать дублирования отправок при конкурентном cron (предусмотреть state/lease).
5. Health не раскрывает конфигурацию; секреты только env вне webroot. Тесты unit/integration с MySQL в изолированной среде; задокументировать PHP CLI + SQL initialization и развёртывание без SSH.
6. Покрыть сбой DB, SMTP, Telegram, 422/403/429, honeypot, SQL injection, повторный worker, отсутствие secret exposure. При отсутствии реального SMTP/tg token — использовать test doubles и честно пометить внешнюю доставку NOT TESTED.

## Definition of Done
201 только при записи в MySQL, no PII in Telegram, автоматическое retry, реальные тесты. PR содержит команды, sha, ограничение PHP версии/hosted cron/SMTP, список ручных действий. Не менять frontend и не сливать PR без review.
