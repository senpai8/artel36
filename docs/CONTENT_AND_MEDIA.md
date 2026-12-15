# Контент и точные промпты для AI-фотографий

Все изображения новые и сгенерированные, без чужих логотипов или ложных маркировок. Упаковки не изображать с текстом, гербами или знаками ГОСТ. Один общий визуальный язык. После получения файлов: ручной выбор, webp/avif оптимизация, alt и лицензии используемого инструмента. Генерация выполнена, все восемь карточек, hero и OG опубликованы. Исходные WebP зафиксированы в frontend/qa/MEDIA_SHA256.json.

## Общий prompt prefix (EN)
Photorealistic premium editorial food photography for an original fictional Russian artisanal charcuterie brand "ARTEL 36". Single authentic sausage product as the hero subject, rich natural food textures, warm soft side lighting, dark forest-green linen, aged oak board, subtle copper cutlery, creamy neutral highlights, carefully styled appetizing still life, shallow depth of field with crisp food detail, elegant restrained minimalism, no people, no brand labels, no typography, no watermark, no certifications, no fake product packaging, no trademark, commercial studio image, 3:2 landscape, realistic proportions. Avoid oversaturated red, plastic textures, blood and raw meat.

## Hero
Wide premium campaign still-life of a rustic wooden cutting board with a tasteful selection of sliced cooked sausage, smoked cervelat and thin cured salami, fresh rosemary, peppercorns, linen in deep forest green, natural morning window light from top left, spacious dark negative area on the left for separately overlaid headline text, heroic product on right, realistic food photography, 16:9 horizontal. NO text/logos/watermark, no people or hands.

## Каталог — добавлять общий prefix к каждой строке
1. doktor-arteli: A whole pale pink cooked bologna-style sausage and 4 clean circular slices revealing fine smooth texture, hand-cut arrangement, warm cream backdrop, macro detail, 4:5 portrait.
2. zerno-dyma: Dark dry-cured salami with coarse visible marbling and pepper grains, one whole log and five thin diagonal slices, cinematic warm light, 4:5 portrait.
3. servelat-kupecheskiy: Oak-smoked cervelat with mosaic meat texture, rustic walnut board, 2/3 log and four slices, 4:5 portrait.
4. krakovskaya-podvorye: Gently curved smoked sausage ring, copper brown casing, 3 slices, muted forest linen, 4:5 portrait.
5. paprika-i-dym: Slender cured sausage seasoned with paprika, deep ruby cut face, subtle paprika powder and dried herbs as props, 4:5 portrait.
6. vetchina-masterskaya: Artisan ham loaf with tender pink interior and delicately browned edge, one thick slice and 3 thin slices, soft cream paper, 4:5 portrait.
7. okhotnichi-nochi: Six slender smoked hunting sausages neatly crossed, lightly wrinkled natural casings, peppercorns and thyme, dark oak, 4:5 portrait.
8. brusnichnyy-perets: Sliced dark smoked delicacy sausage with tiny spice inclusions and a few fresh lingonberries as flavor cue, warm elegant still life, 4:5 portrait.

## Файлы и постобработка
frontend/public/images/hero.webp; products/{slug}.webp; optional hero-small.webp and og-artel36.webp. Не коммитить бездумно 8 исходников по 10 MB. Для карточек цель около 80–200KB webp при приемлемой четкости, hero <350 KB, проверить настоящие размеры. Указывать alt по содержанию без «настоящая сертифицированная» и без «фото реальной продукции» — это иллюстрации вымышленных товаров. Не генерировать людей-производителей, чтобы не создавать ложное подтверждение существования фабрики.

## Адаптивные фотографии каталога

Оригиналы 960×1200 (две позиции) и 1122×1402 (шесть позиций) остаются без изменений. Подготовлены по три размера 320×400, 480×600 и 640×800 для каждой позиции. В frontend/public/images/products/responsive/ лежат готовые WebP; srcset и sizes учитывают ширину колонки и DPR. Уменьшение Lanczos с умеренной резкостью и WebP quality 94 помогает сохранить мелкие фактуры на маленьких карточках. На hover изображение больше не увеличивается. Ленивая загрузка, alt и 4:5 сохранены. Нет апскейла оригинала: если нужны более крупные подлинные детали, требуется исходник большего разрешения.

Для воспроизведения вариантов из того же источника с ImageMagick 7 запустить из frontend `bash scripts/generate-product-images.sh`. Netlify ничего не генерирует дополнительно. Вручную и в тестах проверить сценарии DPR 1/2/3. Старые контрольные суммы оригиналов не изменяются.
