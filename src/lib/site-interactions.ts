import { initDaylightClock } from "./daylight";

export function initSiteChrome() {
  const clockEl = document.getElementById("sf-clock");
  initDaylightClock(clockEl);

  const toggle = document.getElementById("theme-toggle");
  let rapidClicks = 0;
  let lastClickAt = 0;

  function updateThemeLabel() {
    const theme = document.documentElement.dataset.theme;
    const label = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
    toggle?.setAttribute("aria-label", label);
    toggle?.setAttribute("title", label);
  }
  updateThemeLabel();

  toggle?.addEventListener("click", () => {
    const now = performance.now();
    rapidClicks = now - lastClickAt < 650 ? rapidClicks + 1 : 1;
    lastClickAt = now;

    if (rapidClicks >= 7) {
      rapidClicks = 0;
      const isPaper = document.documentElement.dataset.theme === "paper";
      const next = isPaper ? "light" : "paper";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("theme", next === "paper" ? "light" : next); } catch {}
      showToast(next === "paper" ? "warm archive paper unlocked." : "back to default light.");
      updateThemeLabel();
      return;
    }

    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
    updateThemeLabel();
  });

  // One-click copy buttons (footer email, etc.)
  document.querySelectorAll<HTMLButtonElement>("[data-copy-text]").forEach((btn) => {
    const original = btn.textContent ?? "Copy";
    let resetTimer = 0;
    btn.addEventListener("click", async () => {
      const value = btn.dataset.copyText ?? "";
      if (!value) return;
      try {
        await navigator.clipboard.writeText(value);
        btn.textContent = btn.dataset.copiedLabel ?? "Copied";
        btn.dataset.copied = "true";
        window.clearTimeout(resetTimer);
        resetTimer = window.setTimeout(() => {
          btn.textContent = original;
          delete btn.dataset.copied;
        }, 2000);
      } catch {
        window.location.href = `mailto:${value}`;
      }
    });
  });

  // Quiet keyboard easter egg: type "abhi" outside form fields
  let buffer = "";
  let bufferTimer = 0;
  document.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.key.length !== 1) return;
    if (event.target instanceof HTMLElement && event.target.matches("input, textarea, select, [contenteditable]")) return;
    buffer = (buffer + event.key.toLowerCase()).slice(-4);
    window.clearTimeout(bufferTimer);
    bufferTimer = window.setTimeout(() => { buffer = ""; }, 1800);
    if (buffer === "abhi") {
      buffer = "";
      showToast("hey. glad you looked around.");
    }
  });
}

let toastTimer = 0;
export function showToast(message: string) {
  let toast = document.getElementById("site-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "site-toast";
    toast.className = "site-toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast?.classList.remove("is-visible");
  }, 3200);
}
