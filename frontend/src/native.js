/**
 * Мобильное приложение (Capacitor, Android). Вне приложения все функции безопасно ничего не делают.
 *
 * Системная кнопка «Назад»: экраны и шторки регистрируют обработчик через useNativeBack,
 * срабатывает последний зарегистрированный (открытая шторка → вложенный экран → …).
 * Если обработчиков нет — приложение сворачивается, как принято на Android.
 */
import { useEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";

export function isNativeApp() {
  return Capacitor.isNativePlatform();
}

const backStack = [];

export function useNativeBack(enabled, handler) {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    if (!enabled || !isNativeApp()) return undefined;
    const entry = () => latest.current?.();
    backStack.push(entry);
    return () => {
      const i = backStack.lastIndexOf(entry);
      if (i >= 0) backStack.splice(i, 1);
    };
  }, [enabled]);
}

export async function prepareNativeUi() {
  if (!isNativeApp()) return;
  document.documentElement.classList.add("is-native-app");

  const [{ App }, { StatusBar, Style }, { SplashScreen }] = await Promise.all([
    import("@capacitor/app"),
    import("@capacitor/status-bar"),
    import("@capacitor/splash-screen"),
  ]);

  App.addListener("backButton", () => {
    const top = backStack[backStack.length - 1];
    if (top) top();
    else App.minimizeApp();
  });

  try {
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: "#191919" });
  } catch {
    /* iOS: цвет статус-бара задаётся фоном страницы */
  }
  SplashScreen.hide().catch(() => {});
}
