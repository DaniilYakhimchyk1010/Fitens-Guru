/** Пункт навигации в мобильном drawer (крупная зона нажатия). */
export function DrawerNavButton({ active, children, onClick, icon, badge }) {
  return (
    <button
      type="button"
      className={`drawer-nav-item${active ? " is-active" : ""}`}
      onClick={onClick}
    >
      {icon ? <span className="drawer-nav-item__icon" aria-hidden="true">{icon}</span> : null}
      <span className="drawer-nav-item__label">{children}</span>
      {badge ? <span className="drawer-nav-item__badge">{badge}</span> : null}
    </button>
  );
}
