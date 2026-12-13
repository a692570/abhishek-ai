import { catalog, type CatalogBook } from "./catalog";
import { ShelfEngine, type ShelfMode } from "./ShelfEngine";

const dateFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function formatReadDate(iso: string): string {
  return dateFmt.format(new Date(`${iso}T00:00:00Z`));
}

function parseBookHash(): number | null {
  const match = window.location.hash.match(/^#book=(.+)$/);
  if (!match) return null;
  const target = decodeURIComponent(match[1]);
  const index = catalog.findIndex((b) => b.id === target);
  return index >= 0 ? index : null;
}

export function mountShelf(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>("[data-shelf-canvas]");
  const prevBtn = root.querySelector<HTMLButtonElement>("[data-shelf-prev]");
  const nextBtn = root.querySelector<HTMLButtonElement>("[data-shelf-next]");
  const posEl = root.querySelector<HTMLElement>("[data-shelf-position]");
  const actionBtn = root.querySelector<HTMLButtonElement>("[data-shelf-action]");
  const loadingEl = root.querySelector<HTMLElement>("[data-shelf-loading]");
  const loadingTextEl = root.querySelector<HTMLElement>("[data-shelf-loading-text]");
  const fallbackEl = root.querySelector<HTMLElement>("[data-shelf-fallback]");
  const instructionsEl = root.querySelector<HTMLElement>("[data-shelf-instructions]");
  const detailsEl = root.querySelector<HTMLElement>("[data-shelf-details]");
  const pickerEl = root.querySelector<HTMLDetailsElement>("[data-shelf-picker]");
  const previewTitleEl = root.querySelector<HTMLElement>("[data-shelf-preview-title]");
  const previewAuthorEl = root.querySelector<HTMLElement>("[data-shelf-preview-author]");
  const previewNoteEl = root.querySelector<HTMLElement>("[data-shelf-preview-note]");
  const previewOpenBtn = root.querySelector<HTMLButtonElement>("[data-shelf-preview-open]");
  const pickerButtons = [...root.querySelectorAll<HTMLButtonElement>("[data-book-index]")];

  if (!canvas || !prevBtn || !nextBtn || !posEl || !actionBtn || !detailsEl) return;

  let engine: ShelfEngine | null = null;
  let activeIndex = 0;
  let selectedIndex: number | null = null;
  let mode: ShelfMode = "browse";
  let ready = false;
  let failed = false;
  let booted = false;

  const canNavigate = () => ready || failed;
  const isFocused = () => mode !== "browse";
  const currentIndex = () => selectedIndex ?? activeIndex;

  function renderPreview(book: CatalogBook) {
    if (previewTitleEl) previewTitleEl.textContent = book.shortTitle;
    if (previewAuthorEl) previewAuthorEl.textContent = book.author;
    if (previewNoteEl) {
      previewNoteEl.textContent = book.quote || book.description;
    }
  }

  function renderDetails(book: CatalogBook) {
    const titleEl = detailsEl!.querySelector<HTMLElement>("[data-detail-title]");
    const authorEl = detailsEl!.querySelector<HTMLElement>("[data-detail-author]");
    const ratingEl = detailsEl!.querySelector<HTMLElement>("[data-detail-rating]");
    const dateWrapEl = detailsEl!.querySelector<HTMLElement>("[data-detail-date]");
    const labelEl = detailsEl!.querySelector<HTMLElement>("[data-detail-label]");
    const noteEl = detailsEl!.querySelector<HTMLElement>("[data-detail-note]");
    const linkEl = detailsEl!.querySelector<HTMLAnchorElement>("[data-detail-link]");
    const copyBtn = detailsEl!.querySelector<HTMLButtonElement>("[data-detail-copy]");
    const hintEl = detailsEl!.querySelector<HTMLElement>("[data-detail-hint]");

    if (titleEl) titleEl.textContent = book.title;
    if (authorEl) authorEl.textContent = book.author;
    if (ratingEl) ratingEl.textContent = book.rating ? `My rating: ${book.rating} of 5` : "Unrated on Goodreads";
    if (dateWrapEl) {
      if (book.readAt) {
        dateWrapEl.hidden = false;
        dateWrapEl.textContent = `Finished ${formatReadDate(book.readAt)}`;
      } else {
        dateWrapEl.hidden = true;
      }
    }
    if (labelEl && noteEl) {
      if (book.quote) {
        labelEl.hidden = false;
        noteEl.hidden = false;
        labelEl.textContent = book.noteLabel;
        noteEl.textContent = book.quote;
      } else {
        labelEl.hidden = true;
        noteEl.hidden = true;
      }
    }
    if (linkEl) linkEl.href = book.url;
    if (copyBtn) {
      copyBtn.dataset.bookId = book.id;
      copyBtn.textContent = "Copy link";
    }
    if (hintEl) hintEl.hidden = failed;
  }

  function syncUI() {
    const idx = currentIndex();
    const focused = isFocused();
    const navOk = canNavigate();

    root.classList.toggle("is-ready", ready);
    root.classList.toggle("is-active", ready);
    root.classList.toggle("is-focused", focused);
    root.classList.toggle("is-browsing", !focused);
    root.classList.toggle("is-fallback", failed);

    posEl!.textContent = `${idx + 1} of ${catalog.length}`;
    prevBtn!.disabled = !navOk || idx === 0;
    nextBtn!.disabled = !navOk || idx === catalog.length - 1;
    actionBtn!.disabled = !navOk;
    actionBtn!.textContent = focused ? "Back to shelf" : "Open book";

    if (previewOpenBtn) {
      previewOpenBtn.disabled = !navOk;
      previewOpenBtn.hidden = focused;
    }

    if (loadingEl) loadingEl.hidden = ready || failed;
    if (fallbackEl) fallbackEl.hidden = !failed;
    if (canvas) canvas.hidden = failed;

    if (instructionsEl) {
      instructionsEl.textContent = failed
        ? "Every book is available in the reading history below."
        : "Drag sideways to browse · Select a book for details · Esc to return";
    }

    pickerButtons.forEach((btn, i) => {
      btn.disabled = !navOk;
      if (i === idx) btn.setAttribute("aria-current", "true");
      else btn.removeAttribute("aria-current");
    });

    const activeBook = catalog[idx];
    if (activeBook) renderPreview(activeBook);

    const selectedBook = selectedIndex !== null ? catalog[selectedIndex] : null;
    if (focused && selectedBook) {
      renderDetails(selectedBook);
      detailsEl!.hidden = false;
    } else {
      detailsEl!.hidden = true;
    }
  }

  function syncHash(bookId: string | null) {
    try {
      const url = new URL(window.location.href);
      if (bookId) {
        url.hash = `book=${encodeURIComponent(bookId)}`;
      } else if (url.hash.startsWith("#book=")) {
        url.hash = "";
      } else {
        return;
      }
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch {
      // ignore history errors in sandboxed contexts
    }
  }

  function openBook(index: number) {
    const safe = Math.max(0, Math.min(catalog.length - 1, index));
    if (engine) {
      engine.focusBook(safe);
    } else if (failed) {
      selectedIndex = safe;
      activeIndex = safe;
      mode = "inspect";
      syncUI();
      detailsEl?.focus({ preventScroll: true });
      detailsEl?.scrollIntoView({ block: "nearest" });
    }
    syncHash(catalog[safe]?.id ?? null);
  }

  function backToShelf() {
    if (engine) {
      engine.returnToShelf();
    } else {
      selectedIndex = null;
      mode = "browse";
      syncUI();
      pickerEl?.querySelector("summary")?.focus({ preventScroll: true });
    }
    syncHash(null);
  }

  function navigateTo(index: number) {
    const safe = Math.max(0, Math.min(catalog.length - 1, index));
    if (engine) engine.navigateTo(safe);
    else if (failed) openBook(safe);
  }

  function navigateBy(direction: number) {
    if (engine) engine.navigateBy(direction);
    else if (failed) openBook(currentIndex() + direction);
  }

  prevBtn.addEventListener("click", () => navigateBy(-1));
  nextBtn.addEventListener("click", () => navigateBy(1));
  actionBtn.addEventListener("click", () => {
    if (isFocused()) backToShelf();
    else openBook(activeIndex);
  });
  previewOpenBtn?.addEventListener("click", () => openBook(activeIndex));

  pickerButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.bookIndex);
      if (!Number.isFinite(idx)) return;
      openBook(idx);
      if (pickerEl) pickerEl.open = false;
      if (!failed) {
        canvas.focus({ preventScroll: true });
        canvas.scrollIntoView({ block: "nearest" });
      }
    });
  });

  const copyBtn = detailsEl.querySelector<HTMLButtonElement>("[data-detail-copy]");
  copyBtn?.addEventListener("click", async () => {
    const id = copyBtn.dataset.bookId;
    if (!id) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}#book=${encodeURIComponent(id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      copyBtn.textContent = "Link copied";
      window.setTimeout(() => {
        if (copyBtn.dataset.bookId === id) copyBtn.textContent = "Copy link";
      }, 2000);
    } catch {
      window.location.hash = `book=${encodeURIComponent(id)}`;
    }
  });

  root.addEventListener("keydown", (event) => {
    if (!canNavigate() || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof HTMLElement && event.target.matches("input, textarea, select")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      backToShelf();
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      navigateBy(event.key === "ArrowRight" ? 1 : -1);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      navigateTo(event.key === "Home" ? 0 : catalog.length - 1);
    } else if (event.target === canvas) {
      if ((event.key === "Enter" || event.key === " ") && !isFocused()) {
        event.preventDefault();
        openBook(activeIndex);
      } else if (event.key.toLowerCase() === "r") {
        engine?.resetFocusView();
      }
    }
  });

  let themeObserver: MutationObserver | null = null;

  async function bootEngine() {
    if (booted) return;
    booted = true;
    await document.fonts.ready;
    try {
      engine = new ShelfEngine(canvas!, catalog, {
        onActiveIndex: (index) => {
          activeIndex = index;
          syncUI();
        },
        onMode: (nextMode, index) => {
          mode = nextMode;
          selectedIndex = index;
          syncUI();
          if (nextMode === "browse") syncHash(null);
          else if (index !== null) syncHash(catalog[index]?.id ?? null);
        },
        onStatus: (message) => {
          if (loadingTextEl) loadingTextEl.textContent = `${message}…`;
        },
        onReady: () => {
          ready = true;
          syncUI();
          const hashIdx = parseBookHash();
          if (hashIdx !== null) {
            engine?.focusBook(hashIdx);
          }
        },
      });
      themeObserver = new MutationObserver(() => {
        engine?.refreshTheme();
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme", "data-hour"],
      });
    } catch {
      failed = true;
      syncUI();
      const hashIdx = parseBookHash();
      if (hashIdx !== null) openBook(hashIdx);
    }
  }

  syncUI();

  const initialHashBook = parseBookHash();
  if (initialHashBook !== null) {
    activeIndex = initialHashBook;
    syncUI();
    root.scrollIntoView({ behavior: "smooth", block: "start" });
    void bootEngine();
  } else if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          void bootEngine();
        }
      },
      { rootMargin: "240px 0px" },
    );
    io.observe(root);
  } else {
    void bootEngine();
  }

  window.addEventListener("hashchange", () => {
    const idx = parseBookHash();
    if (idx !== null) {
      if (!booted) void bootEngine();
      else openBook(idx);
    }
  });

  window.addEventListener("pagehide", () => {
    themeObserver?.disconnect();
    engine?.dispose();
    engine = null;
  });
}
