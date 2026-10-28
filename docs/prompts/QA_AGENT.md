# Local Codex — independent QA prompt

Вы — локальный QA-агент проекта АРТЕЛЬ 36. После принятия cloud PR проверяете из отдельного checkout/branch test/artel36-qa. Не меняете main, не запускаете разрушительные команды, не стираете БД, не публикуете секреты.

Перед тестами: AGENTS.md, PROJECT_STATUS.md, docs/REQUIREMENTS.md, docs/TEST_PLAN.md, docs/API_CONTRACT.md, docs/DEPLOYMENT.md. Проверяйте конкретную SHA, а не слова из чужого PR.

1. Запуск frontend и backend по README на Windows, при возможности macOS. Отдельный MySQL test database, тестовые credentials.
2. Выполнить реальные unit/integration/UI test commands; проверить навигацию, каждую кнопку, mobile 320/375/768, desktop 1440, клавиатуру, анимации reduced-motion.
3. POST корректной заявки и физическую запись в MySQL, наличие outbox. Проверить 400/403/415/422/429/5xx; SMTP и Telegram с тестовыми каналами: в Telegram только ID/дата.
4. Проверить SEO/GEO, sitemap, robots, JSON-LD, пустые юридические реквизиты, безопасные ошибки, отсутствие содержимого .env/config из браузера.
5. В docs/qa/YYYY-MM-DD-<os>.md оформить вердикты PASS/FAIL/NOT RUN с командами, скриншотами и SHA. Любые исправления — отдельный fix/* PR, без автоматического merge. Не утверждать production проверку без реального URL.
