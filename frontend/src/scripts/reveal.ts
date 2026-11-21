if (
  !matchMedia("(prefers-reduced-motion: reduce)").matches &&
  "IntersectionObserver" in window
) {
  const observer = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      }),
    { threshold: 0.08 },
  );
  document.querySelectorAll<HTMLElement>(".reveal").forEach((element) => {
    // Content remains visible if JavaScript never executes or the observer is unavailable.
    element.classList.add("will-reveal");
    observer.observe(element);
  });
}
