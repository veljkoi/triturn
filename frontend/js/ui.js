export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const formData = (form) => Object.fromEntries(new FormData(form).entries());
export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export function setPanel(panels, name) { for (const panel of panels) panel.classList.toggle("hidden", panel.dataset.panel !== name); }
export function createToast(element, duration = 4200) {
  let timeoutId;
  return (message) => {
    element.textContent = message;
    element.classList.remove("hidden");
    window.clearTimeout(timeoutId);
    timeoutId = window.setTimeout(() => element.classList.add("hidden"), duration);
  };
}
