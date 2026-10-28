# ADR-0001 — Стек под бесплатный российский хостинг

**Дата:** 2026-10-28  
**Статус:** принят в main при слиянии PR #1; ограничение доступности Free-хостинга остаётся открытым.

## Контекст
Изначально предложены Next.js + FastAPI + PostgreSQL + VPS. После ответов заказчика появились ограничения: **0 ₽**, публичная доступность, российское размещение сайта и ПД из форм, email + Telegram уведомления. Для Next.js server + Python API обычно нужен always-on runtime, не предоставляемый типовым free shared-hosting.

## Решение
Astro/TypeScript генерирует SEO-доступный статический HTML; PHP 8.x обслуживает REST API, MySQL/MariaDB — заявки, SMTP РФ + Telegram Bot API доставляют уведомления по outbox. Фронтенд/бэкенд на одном origin. В production размещаем Astro dist и PHP на российском shared-hosting. Два облачных агента по разным слоям, локальный QA независимо.

## Альтернативы
- Next.js + FastAPI + PostgreSQL на VPS: удобен для сложного проекта, но не гарантированно бесплатен.
- GitHub Pages: хорошо для **preview без формы**, но не запускает PHP/MySQL и не подтверждает хранение заявок в РФ. На GitHub Free репозиторий должен быть публичным для Pages.
- Beget Free: PHP/MySQL, но официальные условия https://beget.com/ru/rulesfree запрещают отправлять письма и исходящие TCP-запросы кроме порта 80 — не подходит для готовой формы+уведомлений.
- HostiMan Free: заявляет PHP+MySQL, cron и бесплатный SSL, но фактическую выдачу TLS, исходящий SMTP и Telegram, площадку DB/backup и требования верификации надо подтвердить на конкретном аккаунте.

## Последствия
+ Минимум инфраструктурных затрат, хороший SEO HTML, простая переносимость, рабочий backend без постоянно работающего Python/Node.
− PHP и shared-hosting требуют аккуратной безопасности, outbox + cron и проверки ограничений хостера.
− Нулевой бюджет, HTTPS, SMTP, Telegram, российская локация не гарантированы одновременно. **Не обходить** ограничения путем передачи ПД на зарубежные сервисы или работы формы по HTTP.

## Источники проверки
- https://hostiman.ru/free-hosting
- https://beget.com/ru/rulesfree
- https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
