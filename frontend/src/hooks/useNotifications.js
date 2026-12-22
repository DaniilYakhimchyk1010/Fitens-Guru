import { useEffect, useState } from "react";
import { api } from "../api/client";

const EMPTY = { items: [], unreadCount: 0 };

const fromApi = (data) => ({
  items: Array.isArray(data?.items) ? data.items : [],
  unreadCount: Number(data?.unread_count) || 0,
});

/** Колокольчик: опрос раз в 45 секунд; при открытии списка всё помечается прочитанным. */
export function useNotifications() {
  const [notifications, setNotifications] = useState(EMPTY);

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      try {
        const data = await api.getNotifications();
        if (!cancelled) setNotifications(fromApi(data));
      } catch {
        /* колокольчик не ломает интерфейс */
      }
    }
    poll();
    const timer = setInterval(poll, 45000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  async function openAndMarkRead() {
    try {
      const data = fromApi(await api.getNotifications());
      setNotifications(data);
      if (data.unreadCount > 0) {
        await api.markNotificationsReadAll();
        setNotifications(fromApi(await api.getNotifications()));
      }
    } catch {
      setNotifications(EMPTY);
    }
  }

  return { ...notifications, openAndMarkRead };
}
