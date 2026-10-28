# АРТЕЛЬ 36 — PROJECT STATUS

**Обновлено:** 28.10.2026. **GitHub:** senpai8/artel36. **Цель:** учебный некоммерческий лендинг.

## Принято в main / проверено
- PR #1 «Architecture foundation» **слит 28.10.2026**; merge SHA `c70659a59de04c21148e23cf7e27f6b0a782f16f`. Приняты: `AGENTS.md`, требования, архитектура, контракты `contracts/**`, схема MySQL, базовый CI, бренд и дизайн, план AI-изображений, документы SEO/GEO, черновики юридического checklist и deploy.
- Для SHA архитектурного PR на GitHub Actions «Foundation checks» завершился `success` (это проверка документов/JSON, **не** runtime сайта).
- Архитектурное решение: Astro static + PHP 8.x + MySQL на российском shared-hosting (ADR-0001); zero-budget hosting **не подтверждён** как пригодный под все критерии.
- GitHub Issues: #2 cloud frontend, #3 cloud backend, #4 локальный QA, #5 deployment/блокеры.

## На review / ещё не слито
- PR #6: расширенные ready-to-run промпты frontend/backend, генерация 1 hero + 8 товарных изображений + OG (опционально), план следующего этапа. **Не запускать агентов от ветки PR #6; дождаться его merge в main.**

## Не реализовано
- Реально работающий Astro frontend, изображения, production SEO, PHP API, PostgreSQL не используется (целевая БД **MySQL**), отправка email и Telegram, Docker/локальная интеграция, тесты браузера, публикация по HTTPS.
- Конкретный хостинг/поддомен, реквизиты оператора данных и реальные почтовые/бот credentials не предоставлены — не добавлять их в репозиторий.
- Нет сквозного теста «форма → БД → email / Telegram»; коммерческих продаж не будет.
- Нет презентации конкурентов и итогового production-review.

## Следующие действия
1. Принять PR #6, зафиксировать общий набор промптов.
2. В **двух независимых облачных задачах Codex**, после merge PR #6, стартовать `docs/prompts/FRONTEND_AGENT.md` и `docs/prompts/BACKEND_AGENT.md` от новой main (Issue #2 и Issue #3).
3. Отдельно сгенерировать изображения по `docs/prompts/IMAGE_GENERATION.md`; передать оптимизированные WebP через PR frontend или отдельный media PR.
4. Параллельно выяснить Free хостинг/HTTPS/SMTP/TG/РФ (Issue #5). Не вводить реальные ПД до решения юридических/хостинговых блокеров.
5. После code PR провести review и merge, затем локальный агент по Issue #4 и `docs/prompts/QA_AGENT.md`.
6. После QA: публичный тестовый deploy, юридические документы, проверка 6+2 требований, презентация и приемка.

Развернутый план и gate-критерии: `docs/NEXT_STEPS.md`. Запись в этом файле отражает **факт слитого PR #1**, а не готовность сайта.
