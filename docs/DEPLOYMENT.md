# Развертывание: бесплатный российский shared hosting

> Архивный план для первоначальной PHP/MySQL-архитектуры. Публичная версия размещена на [Netlify](https://artel36.netlify.app/). Действующая инструкция: [frontend/deploy/NETLIFY.md](../frontend/deploy/NETLIFY.md). Ниже сохранены исходные варианты хостинга и серверные проверки.

**Состояние:** план, пока не опубликовано. Никаких реальных заявок до подтверждения HTTPS и наличия информации об операторе данных.

## Почему не GitHub Pages
GitHub Pages отдаёт статический HTML; не запускает PHP и MySQL, не локализует БД заявок в РФ. В Free-аккаунте публикация приватного репозитория через Pages не гарантирована (обычно нужен публичный). Можно использовать для обезличенного preview, но не для финального приема персональных данных.

## Кандидаты
1. HostiMan Free: https://hostiman.ru/free-hosting — 2 PHP-сайта, MySQL, технический домен h1n.ru; верификация фотографии документа или платная альтернатива, обязателен вход в личный кабинет каждые 30 дней. SMTP заявлен доступным; free Let's Encrypt в таблице тарифов **не подтверждён**. Нужны проверки:
   - российская площадка для web/DB/backup;
   - реальный сертификат HTTPS для выданного поддомена без ошибки в браузере;
   - SMTP с российской почтой и доставка;
   - исходящий HTTPS к api.telegram.org (при запрете — честно указать ограничение и искать безопасную альтернативу);
   - FTP доступ и возможность включить scheduled cron.
2. Beget Free: https://beget.com/ru/hosting/free — PHP/MySQL, 1GB и поддомен; **не подходит как полноценный вариант**, поскольку правила https://beget.com/ru/rulesfree запрещают отправку email и исходящий TCP, кроме 80.
3. Если любой free-хостер не даёт надежный HTTPS/SMTP/бот — нужно признать, что STAR и уведомления невозможно выполнить одновременно бесплатно на выбранном тарифе, и обсуждать минимальный платный вариант, а не заявлять выполненное.

## Production layout
- Сборка Astro: frontend/dist/** размещается в публичном корне сайта.
- PHP public entrypoint: backend/public/api/v1/index.php и правила route/rewrite согласно конкретному веб-серверу; НЕ размещать backend/src, config, migration SQL или .env в document root.
- SQL миграции выполнены вручную из панели phpMyAdmin или безопасным backend deploy-скриптом.
- Config вне public webroot на стороне хостера; минимальные права на DB user.
- Cron выполняет доставку email + Telegram по защищенному CLI-скрипту. Если cron не доступен, согласовать безопасный способ post-request dispatch/retry, не делать публичный неавторизованный worker endpoint.
- Принудительный HTTPS, HSTS только после проверки, security headers CSP с учетом загрузок, X-Content-Type-Options, Referer-Policy; no third-party tracking.
- CI может собирать dist в артефакт; параметры FTP не добавлять в GitHub до осознанного настройки secrets, deployment только после QA.

## Последовательность ручной проверки
Проверить hostname/сертификат с другого устройства; открыть сайт на мобильном интернете; выполнить POST с разрешенными **тестовыми** данными и проверить строку MySQL, email, Telegram-ID, журнал outbox; намеренно отключить SMTP и убедиться, что заявка сохранена; проверить повторные попытки cron; публичный доступ к .env/config/sql должен быть 403/404; проверить, что сайт не ссылается на localhost.

## Ссылки на официальные ограничения
https://my.hostiman.ru/knowledge/12/6-limity-tarifov-khostinga
https://my.hostiman.ru/knowledge/5/4-politika-verifikatsii-kliyenta
https://my.hostiman.ru/knowledge/5/1-polzovatelskoye-soglasheniye
https://beget.com/ru/rulesfree
https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
