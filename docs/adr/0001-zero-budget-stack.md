# ADR-0001 — Стек под бесплатный российский хостинг

**Дата:** 2026-10-28  
**Статус:** предложено к принятию в архитектурном PR.

## Контекст
Изначально предложены Next.js + FastAPI + PostgreSQL + VPS. После ответов заказчика появились жесткие требования: **0 ₽**, публичная доступность, российское размещение заявки, email и Telegram уведомления. У обычного бесплатного shared hosting нет постоянно работающих Node/Python процессов и PostgreSQL.

## Решение
Astro/TypeScript со статическим HTML для SEO и скорости; PHP 8.x как REST API; MySQL/MariaDB для заявок; сборка frontend локально/CI, PHP исполняется на российском shared-hosting. Два облачных агента по слоям, локальный QA независим. Интеграция по \`/api/v1\` в одном origin.

## Варианты
- Next.js + FastAPI + PostgreSQL на VPS: удобен для сложного проекта, но не укладывается в безусловно бесплатный hosting.
- GitHub Pages: бесплатный статический frontend, но без безопасного серверного хранения заявок; размещение за пределами РФ не решает STAR-01.
- Beget Free: PHP/MySQL, но официально запрещена отправка писем и внешние TCP-соединения за пределами порта 80; не подходит под оба канала уведомлений.
- HostiMan Free: возможно PHP/MySQL, SMTP; нужна верификация и подтверждение HTTPS/SSL и доступа к Telegram API.

## Последствия
+ Выполнимая недорогая архитектура, можно собрать SEO-friendly HTML без серверного Node runtime.
+ Настоящая БД и формы, два независимых агента.
− Требуется собственная защищенная PHP реализация, а не FastAPI.
− Доступность/HTTPS/Telegram при нулевой цене зависят от конкретного провайдера. При невозможности обеспечить HTTPS или требуемые уведомления на Free — задокументировать ограничение; не обходить требования ценой безопасности.

## Источники для проверки при деплое
- https://hostiman.ru/free-hosting
- https://my.hostiman.ru/knowledge/12/6-limity-tarifov-khostinga
- https://my.hostiman.ru/knowledge/5/4-politika-verifikatsii-kliyenta
- https://beget.com/ru/rulesfree
- https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
