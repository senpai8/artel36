# PROMPT: Cloud Codex B — Backend Engineer / Security / Integration

Скопируйте весь файл во **второго облачного Codex-агента** проекта `senpai8/artel36`.

## Роль и границы
Ты — Senior Backend Engineer. Нужен **реально работающий**, не имитирующий успешную отправку backend учебного лендинга АРТЕЛЬ 36. Два независимых облачных агента работают одновременно: не мешай frontend. Ветка `feature/backend-leads` от свежей `main` **после слияния архитектурных и prompt PR**. Изменять только `backend/**` и backend-тесты; `contracts/**`, `frontend/**`, общие документы и workflows не меняй — предложи архитектурный PR отдельно. Никакого автоматического merge.

Читай перед изменениями: `AGENTS.md`, `PROJECT_STATUS.md`, `docs/ARCHITECTURE.md`, `docs/API_CONTRACT.md`, `docs/REQUIREMENTS.md`, `docs/DEPLOYMENT.md`, `docs/LEGAL_CHECKLIST.md`, `docs/TEST_PLAN.md`, `contracts/products.json`, `contracts/lead-request.schema.json`, `backend/database/schema.sql`, `.env.example`.

## Не менять выбранный стек
- PHP 8.x (ориентир совместимости PHP 8.2+, но проверь требования реального хостинга) без constantly running workers;
- MySQL/MariaDB, PDO prepared statements;
- статическая Astro страница и PHP API на **одном origin** за HTTPS;
- free/shared hosting РФ, вручную загружаем файлы через FTP/панель; cron может быть доступен, но SSH и Docker на production могут отсутствовать;
- Docker Compose для локальной БД/воспроизводимого тестирования допустим в пределах backend/**; серверная совместимость не должна зависеть от Docker на production.

## HTTP контракт
Реализуй:
- `GET /api/v1/health` → `200 {"status":"ok"}` без сведений о базе и секретах;
- `POST /api/v1/leads` принимает JSON по `docs/API_CONTRACT.md` и `contracts/lead-request.schema.json`.
Контракт целиком нормативен; **не переименовывать поля**. Имя 2–80 Unicode символов, телефон 7–24 с фильтрацией допустимых символов и проверкой количества цифр, `product_slug` только из 8 в contracts/products.json либо null, `message` ≤1000, `consent===true`, `consent_version==="v1"`, `website` скрытая honeypot строка пустая. JSON ≤8KiB. Ответ `201 {"id":"uuid","status":"accepted","message":"Заявка сохранена"}` **только после коммита в MySQL**; статусы 400/403/415/422/429/500/503 согласно контракту. Не отправлять полные поля в ошибках или логах.

Никогда не отдавай успешно «отправлено», если нет транзакционной записи. Если SMTP/Telegram сломаны, успешность означает **записано и ожидает доставки**, не «email доставлен».

## База данных и надежность
В `backend/database/schema.sql` задано `leads`, `notification_outbox`, `lead_rate_limits`. Сохранять имя, телефон, запрошенный товар, комментарий, версию/время согласия и время создания. В одной SQL-транзакции вставить заявку и **два** outbox-события (email/telegram). При сбое любой записи откатить. `id` — криптографически случайный UUID. Хранение в utf8mb4, параметры привязывать отдельно, не конкатенировать пользовательский ввод в SQL.

Уведомления:
1. Email: на заранее настроенную **российскую** почту через аутентифицированный SMTP/TLS. Письмо должно содержать тестовую заявку; escape и кодировка безопасны, внешние изображения/трекинг не нужны. При отсутствии SMTP credentials не выдавать отправку за проверенную.
2. Telegram Bot API: **только случайный UUID заявки, UTC-время и тип события**. Не посылать имя, телефон, комментарий, URL с телефонами или любой текст клиента. Ни webhook с клиентскими полями, ни отправку самих заявок в Telegram.
3. CLI-only outbox worker, ограниченный batch, backoff, max retries, состояние `pending/sending/sent/failed`; гонки конкурентных cron учесть (защищённый claim/lease, восстановление зависших задач), не допускать бесконечных дублей. Delivery гарантия at-least-once; если сервис принял, а сеть оборвалась до ack, возможны дубли — задокументируй.
4. Если бесплатный hosting не даёт cron или исходящий HTTPS/SMTP, оставь безопасно работающий API и документируй блокирующее ограничение. **Нельзя** тайно переносить данные на иностранные сервера или менять требования.

## Security
- Production только HTTPS. Конфиг, database SQL, vendor/private files и secrets **вне document root**, публичная папка содержит только PHP entrypoint. Продумай совместимость с Apache rewrite и альтернативный документированный маршрут.
- Защита от CSRF (same-origin Origin/Referer + дополнительный механизм, если выбран), rate limit устойчив к рестартам и не хранит IP в чистом виде; honeypot — лишь вспомогательный слой. Нельзя доверять `X-Forwarded-For` с произвольного клиента.
- Ограничение тела, валидные UTF-8, safe headers, подготовленные выражения PDO, ошибки без trace, secret zero in logs. Проверка методов Content-Type.
- Secrets и персональные данные никогда не отправлять на GitHub, не добавлять их в fixture, CI logs или screenshots.
- Реальные ПД нельзя собирать пока нет правдивого оператора/политики/согласия и проверенного HTTPS/российского хранения. Для тестов использовать специально созданные тестовые контакты. В development допускается HTTP на localhost.

## Разработка и тесты
- Собери `backend/public/`, `backend/src/`, `backend/tests/`, `backend/database/`, `backend/README.md`, пример environment (без секретов). При необходимости добавить composer.json/lock, предпочти проверенную SMTP библиотеку (например, PHPMailer) вместо hand-written SMTP.
- Настрой локальную воспроизводимую MySQL-интеграцию, инструкции для PowerShell Windows и macOS, SQL migration, требования php extensions/CLI, production deploy в shared hosting без shell.
- Запусти php lint, unit tests, **интеграционный тест на реальной MySQL**, негативные кейсы: malformed JSON, 415, 422, неверный consent, fake slug, SQL injections, oversized payload, 429 flood, forbidden Origin, DB down/rollback, SMTP failure/retry, Telegram failure/retry.
- Тестовые дублеры SMTP/Telegram использовать можно только **в тестовой среде**. Не выдавать их за production end-to-end.
- Backend не редактирует frontend, не публикует tokens.

## Отчёт и PR
Создай PR `feat(backend): lead intake, database and notifications` в `main` с изменёнными путями, SHA, точными командами и итогом каждого test suite, инструкцией локального запуска и деплоя, списком ещё не проверенных внешних соединений. Проверки нужно выполнять по возможности, не выдумывать. **Не сливай PR автоматически.**

**Definition of Done:** API и MySQL согласованы с контрактом, база содержит реальные тестовые заявки при 201, outbox хранит уведомления и умеет повторять отправку, security negative cases протестированы; внешние SMTP/Telegram до настройки секретов честно помечены NOT TESTED.
