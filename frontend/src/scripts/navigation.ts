const toggle = document.querySelector<HTMLButtonElement>(".menu-toggle");
const nav = document.querySelector<HTMLElement>("#navigation");
if (toggle && nav) {
  const mobile = matchMedia("(max-width: 960px)");
  let expanded = false;
  const setOpen = (open: boolean, restoreFocus = false) => {
    expanded = open;
    toggle.setAttribute("aria-expanded", String(open));
    nav.hidden = mobile.matches && !open;
    if (restoreFocus) toggle.focus();
  };
  const sync = () => {
    toggle.hidden = !mobile.matches;
    setOpen(false);
  };
  sync();
  mobile.addEventListener("change", sync);
  toggle.addEventListener("click", () => setOpen(!expanded));
  nav.addEventListener("click", (event) => {
    if ((event.target as HTMLElement).closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && expanded) setOpen(false, true);
  });
  document.addEventListener("click", (event) => {
    if (
      expanded &&
      !nav.contains(event.target as Node) &&
      !toggle.contains(event.target as Node)
    )
      setOpen(false);
  });
  document.addEventListener("focusin", (event) => {
    if (
      expanded &&
      !nav.contains(event.target as Node) &&
      event.target !== toggle
    )
      setOpen(false);
  });
}
