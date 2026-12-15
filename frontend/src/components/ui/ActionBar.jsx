/**
 * Панель главного действия (DESIGN_RULES.md, 5.3): закреплена внизу экрана над нижним меню,
 * кнопка во всю ширину. Над кнопкой — одна строка пояснения (hint), например что осталось заполнить.
 *
 * Панель «липкая» (position: sticky) внутри своего блока: ставим её последним элементом формы
 * или секции. withNav={false} — для экранов-процессов без нижнего меню (оплата, тренировка).
 */
export default function ActionBar({ hint, children, withNav = true, className }) {
  return (
    <div className={["ui-action-bar", withNav ? null : "ui-action-bar--no-nav", className].filter(Boolean).join(" ")}>
      {hint ? <p className="ui-action-bar__hint">{hint}</p> : null}
      <div className="ui-action-bar__actions">{children}</div>
    </div>
  );
}
