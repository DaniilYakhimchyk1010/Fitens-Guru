import { useEffect, useState } from "react";
import { api } from "../api/client";

/** Непрочитанное в чате: пока открыт раздел «Чат», счётчик обновляет он сам. */
export function useChatUnread() {
  const [unread, setUnread] = useState(0);
  const [hasMessages, setHasMessages] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      if (document.hidden) return;
      try {
        const data = await api.getChatUnread();
        if (cancelled) return;
        setUnread(data.count);
        setHasMessages(data.hasMessages);
      } catch {
        /* счётчик не ломает интерфейс */
      }
    }
    poll();
    const timer = setInterval(poll, 20000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, []);

  return { unread, setUnread, hasMessages };
}
