export type DayPhase = "dawn" | "morning" | "afternoon" | "evening" | "night";

const sfHourFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  hour: "numeric",
  hour12: false,
});

const sfClockFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function getSanFranciscoHour(date = new Date()): number {
  const raw = Number(sfHourFormatter.format(date));
  return Number.isFinite(raw) ? raw % 24 : 12;
}

export function getDayPhase(hour = getSanFranciscoHour()): DayPhase {
  if (hour >= 5 && hour < 8) return "dawn";
  if (hour >= 8 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}

export function formatSanFranciscoClock(date = new Date()): string {
  const formatted = sfClockFormatter.format(date);
  return formatted.startsWith("24:") ? `00:${formatted.slice(3)}` : formatted;
}

export function applyDaylightPhase(date = new Date()): DayPhase {
  const phase = getDayPhase(getSanFranciscoHour(date));
  if (document.documentElement.dataset.hour !== phase) {
    document.documentElement.dataset.hour = phase;
  }
  return phase;
}

export function initDaylightClock(clockEl: HTMLElement | null): () => void {
  const update = () => {
    const now = new Date();
    const phase = applyDaylightPhase(now);
    if (clockEl) {
      clockEl.textContent = `SF ${formatSanFranciscoClock(now)}`;
      clockEl.title = `San Francisco local time (${phase})`;
    }
  };
  update();
  const timer = window.setInterval(update, 30_000);
  return () => window.clearInterval(timer);
}
