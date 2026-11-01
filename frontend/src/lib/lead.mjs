export const consentVersion = "v1";
/** @param {string} value */
const length = (value) => Array.from(value).length;
// PHP trim's default ASCII set; do not strip Unicode spaces or hide controls.
/** @param {string} value */
const phpTrim = (value) => value.replace(/^[\x00\x09-\x0b\x0d ]+|[\x00\x09-\x0b\x0d ]+$/g, "");
/** @param {string} value */
const malformedUnicode = (value) => /[\ud800-\udfff]/u.test(value);
/** @param {{name:string,phone:string,message:string,consent:boolean}} data */
export function validateLead(data) {
  /** @type {Record<string,string>} */
  const errors = {};
  const phoneDigits = data.phone.replace(/[^0-9]/g, "").length;
  if (length(data.name) > 80 || length(phpTrim(data.name)) < 2 ||
      /[\x00-\x1f\x7f]/.test(data.name) || malformedUnicode(data.name))
    errors.name = "Введите имя: от 2 до 80 символов, без управляющих символов.";
  // Backend PCRE /u (without UCP) uses ASCII whitespace; controls are forbidden.
  if (!/^[+()0-9 -]+$/.test(data.phone) || /[\x00-\x1f\x7f]/.test(data.phone) ||
      length(data.phone) < 7 || length(data.phone) > 24 || phoneDigits < 7 || phoneDigits > 15)
    errors.phone = "Введите телефон: от 7 до 15 цифр, до 24 символов; допустим обычный пробел.";
  if (length(data.message) > 1000 || data.message.includes("\0") || malformedUnicode(data.message))
    errors.message = "Не более 1000 символов; нулевой символ недопустим.";
  if (data.consent !== true)
    errors.consent = "Для отправки нужно отдельное согласие.";
  return errors;
}
/** @param {number} status */
export function errorMessage(status) {
  if (status === 429)
    return "Слишком много попыток. Подождите немного перед следующей отправкой.";
  if (status === 403)
    return "Отправка отклонена. Обновите страницу и попробуйте ещё раз.";
  if (status === 422) return "Проверьте заполнение полей и отдельное согласие.";
  if (status === 400 || status === 415)
    return "Не удалось отправить вопрос. Обновите страницу и попробуйте ещё раз.";
  return "Отправка пока недоступна. Попробуйте позже.";
}
