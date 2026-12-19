import { useEffect, useState } from "react";
import { Button } from "./ui";
import { disablePush, enablePush, getPushState } from "../push";

const HINTS = {
  "home-screen": "Чтобы получать уведомления на iPhone, добавьте сайт на экран «Домой» и откройте его оттуда.",
  denied: "Уведомления запрещены в браузере. Разрешите их для этого сайта в настройках браузера.",
  off: "Получайте уведомления, даже когда сайт закрыт.",
  on: "Уведомления приходят на это устройство.",
};

export default function PushToggle() {
  const [state, setState] = useState("unavailable");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    getPushState()
      .then((next) => !cancelled && setState(next))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      setState(await (state === "on" ? disablePush() : enablePush()));
    } catch {
      setError("Не удалось изменить настройку. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  if (state === "unavailable") return null;
  return (
    <div className="push-toggle">
      <p className="push-toggle__text">{HINTS[state]}</p>
      {state === "on" || state === "off" ? (
        <Button variant={state === "on" ? "text" : "secondary"} size="sm" loading={busy} onClick={toggle}>
          {state === "on" ? "Отключить" : "Включить"}
        </Button>
      ) : null}
      {error ? (
        <p className="push-toggle__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
