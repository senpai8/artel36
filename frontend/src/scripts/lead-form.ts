import { consentVersion, errorMessage, validateLead } from "../lib/lead.mjs";

const form = document.querySelector<HTMLFormElement>("#lead-form");
if (form) {
  const fields = form.querySelector<HTMLFieldSetElement>("#lead-fields")!;
  const status = form.querySelector<HTMLParagraphElement>("#form-status")!;
  const button = form.querySelector<HTMLButtonElement>(
    'button[type="submit"]',
  )!;
  const product = form.querySelector<HTMLSelectElement>("#product")!;
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  // Legal gate is deliberately fail-closed. Public collection requires a reviewed change.
  const setDisabled = (disabled: boolean) => {
    fields
      .querySelectorAll<
        | HTMLInputElement
        | HTMLSelectElement
        | HTMLTextAreaElement
        | HTMLButtonElement
      >("input, select, textarea, button")
      .forEach((control) => {
        control.disabled = disabled;
      });
  };
  setDisabled(!local);
  form.hidden = !local;
  const closed = document.querySelector<HTMLElement>("#feedback-closed")!;
  closed.hidden = local;
  document.querySelector<HTMLElement>("#local-only")!.hidden = !local;
  if (local)
    status.textContent =
      "Локальный тестовый режим. Используйте только вымышленные данные.";
  const slugs = Array.from(product.options).map((option) => option.value);
  const pickProduct = (slug: string) => {
    if (slugs.includes(slug)) product.value = slug;
  };
  const initial = new URLSearchParams(location.search).get("product");
  if (initial) pickProduct(initial);
  document
    .querySelectorAll<HTMLAnchorElement>("[data-product]")
    .forEach((link) =>
      link.addEventListener("click", (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
          return;
        event.preventDefault();
        pickProduct(link.dataset.product!);
        document.querySelector("#contact")?.scrollIntoView({
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        });
        history.replaceState(null, "", "#contact");
        (local ? product : closed).focus({ preventScroll: true });
      }),
    );
  const showErrors = (errors: Record<string, string>) => {
    for (const key of ["name", "phone", "message", "consent"]) {
      const input = form.querySelector<HTMLElement>(`#${key}`)!;
      const error = form.querySelector<HTMLElement>(`#${key}-error`)!;
      error.textContent = errors[key] ?? "";
      input.setAttribute("aria-invalid", String(Boolean(errors[key])));
    }
    const first = Object.keys(errors)[0];
    if (first) form.querySelector<HTMLElement>(`#${first}`)?.focus();
  };
  let pending = false;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!local || pending) return;
    const data = new FormData(form);
    const payload = {
      name: String(data.get("name") ?? ""),
      phone: String(data.get("phone") ?? ""),
      product_slug: product.value || null,
      message: String(data.get("message") ?? ""),
      consent: data.get("consent") === "on",
      consent_version: consentVersion,
      website: String(data.get("website") ?? ""),
    };
    const errors = validateLead(payload);
    showErrors(errors);
    if (Object.keys(errors).length) {
      status.textContent = "Проверьте отмеченные поля.";
      return;
    }
    pending = true;
    setDisabled(true);
    form.setAttribute("aria-busy", "true");
    button.textContent = "Отправляем…";
    status.textContent = "Сохраняем тестовый вопрос…";
    status.dataset.state = "pending";
    const controller = new AbortController();
    const slowNotice = window.setTimeout(() => {
      status.textContent = "Сервер отвечает дольше обычного. Дождитесь результата; повторная отправка пока заблокирована.";
    }, 15000);
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch("/api/v1/leads", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (response.status === 201) {
        // Even a 201 with an HTML preview fallback is not confirmation of persistence.
        const result: unknown = await response.json();
        if (
          !result ||
          typeof result !== "object" ||
          !("status" in result) ||
          result.status !== "accepted" ||
          !("id" in result) ||
          typeof result.id !== "string" ||
          !result.id
        )
          throw new Error("Invalid acknowledgement");
        if (controller.signal.aborted) throw new Error("Acknowledgement after timeout");
        form.reset();
        showErrors({});
        status.textContent =
          "Вопрос сохранён. Спасибо за участие в тестировании!";
        status.dataset.state = "success";
      } else {
        status.textContent = errorMessage(response.status);
        status.dataset.state = "error";
        if (response.status === 422) {
          const result = await response.json().catch(() => null);
          const messages: Record<string, string> = {
            name: "Проверьте имя: от 2 до 80 символов.",
            phone: "Проверьте формат тестового телефона.",
            message: "Проверьте длину сообщения.",
            consent: "Подтвердите отдельное согласие.",
          };
          if (result?.fields && typeof result.fields === "object") {
            setDisabled(false);
            showErrors(
              Object.fromEntries(
                Object.keys(result.fields)
                  .filter((key) => key in messages)
                  .map((key) => [key, messages[key]]),
              ),
            );
          }
        }
      }
    } catch {
      status.textContent =
        "Результат отправки неизвестен. Сервер мог сохранить вопрос до разрыва связи. Автоматического повтора нет; повторная отправка может создать дубль.";
      status.dataset.state = "unknown";
    } finally {
      clearTimeout(timeout);
      clearTimeout(slowNotice);
      pending = false;
      setDisabled(false);
      form.removeAttribute("aria-busy");
      if (status.dataset.state === "unknown")
        button.textContent = "Отправить ещё раз (возможен дубль)";
      else button.innerHTML = 'Отправить вопрос <span aria-hidden="true">↗</span>';
    }
  });
}
