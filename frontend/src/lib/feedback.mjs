// Only owner-confirmed destinations. Exact matching also rejects extra URL data.
const form = "https://forms.yandex.ru/u/6b05e10cc45c0736402a1e65";
const bot = "https://t.me/artel_36bot";

export function feedbackConfig(mode, formUrl, botUrl) {
  if (mode !== "yandex-form" || formUrl !== form || botUrl !== bot) return null;
  return { form, bot, embed: form + "?iframe=1" };
}
