# Cloud Codex A — Frontend implementation prompt

Вы — Frontend Agent проекта АРТЕЛЬ 36. Работайте на ветке feature/frontend-landing от принятых main и отдельном PR. Читайте AGENTS.md, PROJECT_STATUS.md, docs/PRODUCT_BRIEF.md, docs/REQUIREMENTS.md, docs/DESIGN_SYSTEM.md, docs/SEO_GEO.md, docs/API_CONTRACT.md, contracts/products.json и docs/CONTENT_AND_MEDIA.md. Не изменяйте backend/**, contracts/**, общие документы и shared CI без согласования.

## Цель
Полноценный адаптивный SEO-ready лендинг с 8 вымышленными товарами, качественной навигацией, рабочей формой через /api/v1/leads, фактически доступными политикой/согласием/условиями. Архитектура — Astro + TypeScript + минимум JS; интерактивность React islands только если это оправдано. Не делайте ложный успех формы и fake buttons.

## Задачи
1. Создать frontend/ с package.json, lockfile, tsconfig, Astro конфигом и README командами для Windows/macOS.
2. Собрать фирменный стиль, hero, историю, особенности, каталог 8 продуктов из contracts/products.json, FAQ, form, footer; mobile menu, anchors, skip link, keyboard и reduced-motion. Показать заметно, что сайт учебный и продукты вымышлены.
3. Продуктовый CTA передает slug товара в форму; форма валидирует имя, телефон, optional message, unchecked consent v1. Отправляет реальный POST /api/v1/leads; success только при 201; ошибки 4xx/5xx понятны.
4. Подготовить /privacy, /consent, /terms как **черновые юридические страницы**. Если нет реквизитов реального оператора/HTTPS/backend, публично форму с реальными данными выключить, оставить ограниченный demo mode. Не придумывать данные оператора.
5. SEO: настоящий HTML, title/description/OG, itemlist JSON-LD без ложных offers/reviews, sitemap/robots с env PUBLIC_SITE_URL и без localhost.
6. Подготовить assets manifest, временные локальные neutral SVG placeholders до генерации изображений, не использовать картинки с чужими брендами, не публиковать мок как реальный фотоотзыв.
7. Tests: typecheck/build/lint и хотя бы основные browser smoke на мобильных/десктопных ширинах, форма на настоящем API после интеграции.

## Definition of Done
Все кнопки работают; build без ошибок; screenshots mobile/desktop; нет секретов, реальных ПД в git; нет несоответствий контракту. PR сообщает точную SHA, выполненные тесты и реальные ограничения. Не сливать самостоятельно.
