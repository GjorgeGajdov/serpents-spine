import { t } from "./i18n";

/**
 * A file the game needs could not be downloaded, even after trying again (see net.ts): say so over the loading screen and
 * offer to start again. Plain HTML in index.html; its button reloads the page.
 */
export function showFailed(error?: unknown): void {
  console.error("The game could not load", error);
  const overlay = document.getElementById("failed");
  if (!overlay) return;
  const words: Record<string, string> = {
    "failed-title": "failed.title",
    "failed-note": "failed.note",
    "failed-retry": "failed.retry",
  };
  for (const [id, key] of Object.entries(words)) {
    const el = document.getElementById(id);
    if (el) el.textContent = t(key as Parameters<typeof t>[0]);
  }
  // What went wrong, small, so a player can send it on: the browser's own words, cut short.
  const detail = document.getElementById("failed-detail");
  if (detail && error !== undefined)
    detail.textContent = String(
      (error as { message?: string })?.message ?? error,
    ).slice(0, 160);
  document
    .getElementById("failed-retry")
    ?.addEventListener("click", () => location.reload());
  overlay.classList.add("on");
}
