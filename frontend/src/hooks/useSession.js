import { useEffect, useState } from "react";
import { api } from "../api/client";
import { attachPushToUser, detachPushFromUser } from "../push";

/** Наши сообщения приходят по-русски; служебные коды Google человеку не показываем. */
function oauthErrorText(message, fallback) {
  if (message === "access_denied") return "Вы не дали доступ к аккаунту Google";
  return /[а-яё]/i.test(message || "") ? message : fallback;
}

/**
 * Кто вошёл. Сама сессия — в HttpOnly-cookie, поэтому при открытии страницы
 * спрашиваем сервер (/api/auth/me), а не читаем что-то из браузера.
 */
export function useSession() {
  const [authLoading, setAuthLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);
  const [error, setError] = useState("");
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(false);
  /** Тренер вернулся после подключения Google Календаря: открываем «Заметки». */
  const [returnedFromCalendar, setReturnedFromCalendar] = useState(false);

  async function loadCurrentUser() {
    try {
      setCurrentUser(await api.me());
    } catch {
      setCurrentUser(null);
    } finally {
      setAuthLoading(false);
    }
  }

  // Google возвращает на сайт с итогом в адресе: показываем его и чистим адрес.
  function readOAuthResult() {
    const params = new URLSearchParams(window.location.search);
    const oauth = params.get("oauth");
    const oauthCalendar = params.get("oauth_calendar");
    if (!oauth && !oauthCalendar) return;
    if (oauth === "error") {
      setError(oauthErrorText(params.get("message"), "Не удалось войти через Google. Попробуйте ещё раз"));
    }
    if (oauthCalendar) setReturnedFromCalendar(true);
    if (oauthCalendar === "error") {
      setError(oauthErrorText(params.get("message"), "Не удалось подключить Google Календарь. Попробуйте ещё раз"));
    }
    for (const key of ["oauth", "oauth_calendar", "message"]) params.delete(key);
    const query = params.toString();
    window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }

  useEffect(() => {
    loadCurrentUser();
    readOAuthResult();
    api
      .getGoogleOAuthStatus()
      .then((data) => setGoogleOAuthEnabled(Boolean(data?.enabled)))
      .catch(() => setGoogleOAuthEnabled(false));
  }, []);

  useEffect(() => {
    if (currentUser?.id) attachPushToUser().catch(() => {});
  }, [currentUser?.id]);

  async function logout() {
    await detachPushFromUser().catch(() => null);
    await api.logout().catch(() => null);
    setReturnedFromCalendar(false);
    setCurrentUser(null);
  }

  return {
    authLoading,
    currentUser,
    setCurrentUser,
    logout,
    error,
    setError,
    googleOAuthEnabled,
    returnedFromCalendar,
  };
}
