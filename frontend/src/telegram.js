/** Telegram Mini App helpers (safe outside Telegram). */

export function getTelegramWebApp() {
  if (typeof window === "undefined") return null;
  return window.Telegram?.WebApp || null;
}

/** Есть ли initData — можно логиниться через Telegram. */
export function isTelegramMiniApp() {
  const wa = getTelegramWebApp();
  if (!wa) return false;
  return Boolean(String(wa.initData || "").trim());
}

/** Открыто ли внутри Telegram WebView (для UI). */
export function isTelegramEnvironment() {
  const wa = getTelegramWebApp();
  if (!wa) return false;
  if (String(wa.initData || "").trim()) return true;
  const platform = String(wa.platform || "").toLowerCase();
  return Boolean(platform && platform !== "unknown");
}

export function getTelegramInitData() {
  const wa = getTelegramWebApp();
  return wa ? String(wa.initData || "").trim() : "";
}

/** Палитра как в Figma Fitness App — не подстраиваемся под тему Telegram. */
const BRAND = {
  bg: "#191919",
  bgElevated: "#1f1f1f",
  surface: "#2a2a2a",
  surfaceSoft: "#323232",
  text: "#ffffff",
  muted: "#a0a0a0",
  accent: "#b8f201",
  onAccent: "#121212",
};

function applyTelegramTheme(wa) {
  const root = document.documentElement;

  root.style.setProperty("--tg-bg", BRAND.bg);
  root.style.setProperty("--tg-text", BRAND.text);
  root.style.setProperty("--tg-hint", BRAND.muted);
  root.style.setProperty("--tg-button", BRAND.accent);
  root.style.setProperty("--tg-button-text", BRAND.onAccent);
  root.style.setProperty("--tg-secondary-bg", BRAND.bgElevated);

  root.style.setProperty("--bg", BRAND.bg);
  root.style.setProperty("--bg-elevated", BRAND.bgElevated);
  root.style.setProperty("--surface", BRAND.surface);
  root.style.setProperty("--surface-soft", BRAND.surfaceSoft);
  root.style.setProperty("--text", BRAND.text);
  root.style.setProperty("--muted", BRAND.muted);
  root.style.setProperty("--accent", BRAND.accent);
  root.style.setProperty("--accent-hover", "#a6db00");
  root.style.setProperty("--on-accent", BRAND.onAccent);

  try {
    if (typeof wa.setHeaderColor === "function") wa.setHeaderColor(BRAND.bg);
    if (typeof wa.setBackgroundColor === "function") {
      wa.setBackgroundColor(BRAND.bg);
    }
  } catch {
    /* older clients */
  }

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", BRAND.bg);
}

function applyTelegramViewport(wa) {
  const root = document.documentElement;
  const h =
    Number(wa.viewportStableHeight) ||
    Number(wa.viewportHeight) ||
    window.innerHeight ||
    0;
  if (h > 0) {
    root.style.setProperty("--tg-viewport-stable-height", `${Math.round(h)}px`);
  }
  const safeTop = wa.contentSafeAreaInset?.top ?? wa.safeAreaInset?.top ?? 0;
  const safeBottom =
    wa.contentSafeAreaInset?.bottom ?? wa.safeAreaInset?.bottom ?? 0;
  root.style.setProperty("--tg-safe-top", `${Number(safeTop) || 0}px`);
  root.style.setProperty("--tg-safe-bottom", `${Number(safeBottom) || 0}px`);
}

export function prepareTelegramUi() {
  const wa = getTelegramWebApp();
  if (!wa || !isTelegramEnvironment()) return;

  try {
    document.documentElement.classList.add("tg-mini-app");
    document.body.classList.add("tg-mini-app");

    // В браузере масштабирование разрешено (доступность, DESIGN_RULES.md 6).
    // Внутри Telegram жест масштабирования конфликтует со свайпами Mini App — отключаем.
    const viewport = document.querySelector('meta[name="viewport"]');
    if (viewport) {
      viewport.setAttribute(
        "content",
        "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover"
      );
    }

    wa.ready();
    if (typeof wa.expand === "function") wa.expand();
    if (typeof wa.disableVerticalSwipes === "function") {
      try {
        wa.disableVerticalSwipes();
      } catch {
        /* older clients */
      }
    }

    applyTelegramTheme(wa);
    applyTelegramViewport(wa);

    if (typeof wa.onEvent === "function") {
      wa.onEvent("themeChanged", () => applyTelegramTheme(wa));
      wa.onEvent("viewportChanged", () => applyTelegramViewport(wa));
      wa.onEvent("safeAreaChanged", () => applyTelegramViewport(wa));
      wa.onEvent("contentSafeAreaChanged", () => applyTelegramViewport(wa));
    }
  } catch {
    /* ignore */
  }
}
