import { useEffect } from "react";
import {
  IconChat,
  IconHome,
  IconGoal,
  IconBell,
  IconProfile,
  IconManage,
  IconNotes,
  IconCalendar,
  IconStats,
  IconIdCard,
  IconSearch,
} from "./Icons";

const ICONS = {
  chat: IconChat,
  home: IconHome,
  goal: IconGoal,
  alerts: IconBell,
  profile: IconProfile,
  manage: IconManage,
  notes: IconNotes,
  calendar: IconCalendar,
  stats: IconStats,
  card: IconIdCard,
  search: IconSearch,
};

/**
 * Пока открыта экранная клавиатура, нижнее меню прячется (DESIGN_RULES.md, 5.2):
 * иначе оно поднимается над клавиатурой и закрывает поле ввода.
 */
function useKeyboardOpenClass() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const update = () => {
      const keyboardOpen = window.innerHeight - vv.height > 150;
      document.body.classList.toggle("keyboard-open", keyboardOpen);
    };
    vv.addEventListener("resize", update);
    update();
    return () => {
      vv.removeEventListener("resize", update);
      document.body.classList.remove("keyboard-open");
    };
  }, []);
}

function formatBadge(value) {
  if (!value) return null;
  if (value === true) return "";
  return value > 9 ? "9+" : String(value);
}

/**
 * Нижнее меню (DESIGN_RULES.md, 5.2): 3–5 разделов верхнего уровня.
 * Активный пункт — лаймовая плашка вокруг иконки и жирная подпись.
 * Повторное нажатие на активный пункт прокручивает экран наверх.
 * item.badge: число (новые заявки) или true (просто точка).
 */
export default function BottomNav({ items, activeId, onChange }) {
  useKeyboardOpenClass();
  return (
    <nav className="fg-nav" aria-label="Основная навигация" style={{ "--fg-nav-cols": items.length }}>
      {items.map((item) => {
        const Icon = ICONS[item.icon] || IconHome;
        const active = item.id === activeId;
        const badge = formatBadge(item.badge);
        return (
          <button
            key={item.id}
            type="button"
            className={`ui-raw fg-nav__item${active ? " is-active" : ""}`}
            aria-current={active ? "page" : undefined}
            onClick={() => {
              if (active) window.scrollTo({ top: 0, behavior: "smooth" });
              onChange(item.id);
            }}
          >
            <span className="fg-nav__pill" aria-hidden="true">
              <Icon size={24} active={active} />
              {badge != null ? <span className={`fg-nav__badge${badge ? "" : " fg-nav__badge--dot"}`}>{badge}</span> : null}
            </span>
            <span className="fg-nav__label">
              {item.label}
              {badge ? <span className="visually-hidden">, новых: {badge}</span> : null}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
