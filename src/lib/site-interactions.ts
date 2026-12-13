import { initDaylightClock } from "./daylight";

export function setSiteTheme(next: "light" | "dark" | "paper", originEl?: HTMLElement | null) {
  const apply = () => {
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next === "paper" ? "light" : next);
    } catch {}
    syncThemeButtons();
  };

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const docWithVT = document as Document & {
    startViewTransition?: (cb: () => void) => { ready: Promise<void> };
  };

  if (!reduced && typeof docWithVT.startViewTransition === "function" && originEl) {
    const rect = originEl.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const maxR = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );
    const transition = docWithVT.startViewTransition(apply);
    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${maxR}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 380,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            pseudoElement: "::view-transition-new(root)",
          },
        );
      })
      .catch(() => {});
  } else {
    apply();
  }
}

export function syncThemeButtons() {
  const current = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  document.querySelectorAll<HTMLButtonElement>("[data-set-theme]").forEach((btn) => {
    const active = btn.dataset.setTheme === current;
    btn.setAttribute("aria-pressed", active ? "true" : "false");
    btn.classList.toggle("is-active", active);
  });
}

export function initSiteChrome() {
  const clockEl = document.getElementById("sf-clock");
  initDaylightClock(clockEl);
  syncThemeButtons();

  let rapidClicks = 0;
  let lastClickAt = 0;

  document.querySelectorAll<HTMLButtonElement>("[data-set-theme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.setTheme === "dark" ? "dark" : "light";
      const now = performance.now();
      rapidClicks = now - lastClickAt < 650 ? rapidClicks + 1 : 1;
      lastClickAt = now;

      if (rapidClicks >= 7) {
        rapidClicks = 0;
        const isPaper = document.documentElement.dataset.theme === "paper";
        const next = isPaper ? "light" : "paper";
        setSiteTheme(next, btn);
        showToast(next === "paper" ? "warm archive paper unlocked." : "back to default light.");
        return;
      }

      if (document.documentElement.dataset.theme !== target) {
        setSiteTheme(target, btn);
      }
    });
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
    if (document.getElementById("cmd-palette")?.classList.contains("is-open")) return;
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
