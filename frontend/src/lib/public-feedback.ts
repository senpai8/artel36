import { feedbackConfig } from '../lib/feedback.mjs';
export const feedback = feedbackConfig(import.meta.env.PUBLIC_FEEDBACK_MODE,
  import.meta.env.PUBLIC_YANDEX_FORM_URL, import.meta.env.PUBLIC_TELEGRAM_BOT_URL);
