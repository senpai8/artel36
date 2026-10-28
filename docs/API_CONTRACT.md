# Public HTTP API contract v1

**Base URL:** same origin \`/api/v1\`. Все ответы JSON UTF-8; никакого CORS на произвольные домены. Производственный запрос только HTTPS.

## GET /api/v1/health
200: \`{"status":"ok"}\`. Не возвращать конфигурацию, секреты или персональные данные. Внешний health не должен раскрывать детали БД.

## POST /api/v1/leads
Content-Type: application/json
Body:
\`\`\`json
{
  "name": "Иван",
  "phone": "+79990000000",
  "product_slug": "doktor-arteli",
  "message": "Можно узнать подробнее о продукте?",
  "consent": true,
  "consent_version": "v1",
  "website": ""
}
\`\`\`
- Required: name (2..80 символов), phone (7..24 символов, синтаксис и цифровая длина проверяются на сервере), consent строго true, consent_version строго опубликованная текущая версия, website пустая honeypot-строка (опционально).
- Optional: product_slug (одно из значений products.json или null), message (0..1000 символов).
- Не принимать price, payment, delivery, произвольные поля оператора. Тело ≤ 8KiB. HTML/JS не интерпретировать, экранировать при показе в письме.
- 201: \`{"id":"generated-uuid","status":"accepted","message":"Заявка сохранена"}\` только после записи в MySQL.
- 400: malformed JSON; 415: non-JSON Content-Type; 422: field/consent validation with \`{"code":"VALIDATION_ERROR","fields":{"phone":"invalid"}}\`; 403: origin/security failure; 429: rate limit; 500/503: no write success. Ошибки не содержат введенных посетителем данных.
- Клиент при 429/5xx показывает нейтральное сообщение, не изображает успешную отправку; retry пользователя может создать дубль — frontend блокирует повторную отправку пока запрос выполняется.
- Проверка Origin/CSRF и rate limits должны быть на сервере; не считать honeypot единственным механизмом защиты.

## Доставка уведомлений
Отправка происходит из надежного outbox после коммита записи:
- Email (SMTP на российскую почту) содержит заявку, при предварительном подтверждении допустимости этой операции.
- Telegram не содержит клиента: только событие, случайный ID заявки и время. Telegram может быть недоступен — запрос все равно 201, если запись в БД прошла.
- Cron worker повторяет попытки с backoff; при исчерпании пишет финальный статус. Не делать публичный endpoint для просмотра заявки по ID.

## Изменение контракта
Совместное решение архитектора + обоих cloud-агентов до реализации, версия схемы/документа и отдельный PR. Контракт для валидатора запроса: contracts/lead-request.schema.json.
