/**
 * Боковое меню десктопа (DESIGN_RULES.md, 6: «с 1024 px — боковая навигация 240 px вместо нижнего меню»).
 *
 * Правила десктопной навигации:
 *  - все разделы роли видны сразу, без гамбургера и выдвижной панели;
 *  - активный пункт подсвечен и помечен aria-current="page";
 *  - вторичные инструменты (библиотека, настройки) — отдельной группой ниже;
 *  - аккаунт и «Выйти» — в правом верхнем углу шапки (HeaderAccount);
 *  - меню закреплено и не прокручивается вместе с содержимым.
 */
export default function AppSidebar({ sections, onBrandClick }) {
  return (
    <aside className="fg-sidebar" aria-label="Боковое меню">
      <button type="button" className="ui-raw fg-sidebar__brand" onClick={onBrandClick} aria-label="Fitnes Guru — на главную раздела">
        <img src="/logo-fitnes-guru.jpg" alt="" width={36} height={36} />
        <span className="fg-sidebar__wordmark">
          fitnes <em>guru</em>
        </span>
      </button>

      <nav className="fg-sidebar__nav" aria-label="Разделы">
        {sections.map((section) => (
          <div key={section.heading} className="fg-sidebar__group">
            <p className="fg-sidebar__heading">{section.heading}</p>
            <ul>
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`ui-raw fg-sidebar__item${item.active ? " is-active" : ""}`}
                      aria-current={item.active ? "page" : undefined}
                      onClick={item.onClick}
                    >
                      {Icon ? <Icon size={20} active={item.active} /> : null}
                      <span className="fg-sidebar__label">{item.label}</span>
                      {item.badge ? (
                        <span className="fg-sidebar__badge">
                          {item.badge > 9 ? "9+" : item.badge}
                          <span className="visually-hidden"> новых</span>
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
