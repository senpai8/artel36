export const consentVersion = "v1";
/** @param {{name:string,phone:string,message:string,consent:boolean}} data */
export function validateLead(data) {
  /** @type {Record<string,string>} */
  const errors = {};
  const phoneDigits = data.phone.replace(/\D/g, "").length;
  if (data.name.trim().length < 2 || data.name.trim().length > 80)
    errors.name = "Введите имя: от 2 до 80 символов.";
  if (
    !/^[+()0-9\s-]+$/.test(data.phone) ||
    data.phone.length < 7 ||
    data.phone.length > 24 ||
    phoneDigits < 7 ||
    phoneDigits > 15
  )
    errors.phone = "Введите телефон: от 7 до 15 цифр, до 24 символов.";
  if (data.message.length > 1000) errors.message = "Не более 1000 символов.";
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
