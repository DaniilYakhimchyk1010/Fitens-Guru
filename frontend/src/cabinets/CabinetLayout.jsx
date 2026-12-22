import { useCallback, useEffect, useState } from "react";
import AppSidebar from "../components/AppSidebar";
import BottomNav from "../components/BottomNav";
import { DrawerNavButton } from "../components/DrawerNavButton";
import HeaderAccount from "../components/HeaderAccount";
import { IconBell } from "../components/Icons";
import MobileDrawer from "../components/MobileDrawer";
import TopBar from "../components/TopBar";
import { Button } from "../components/ui";
import { useNotifications } from "../hooks/useNotifications";
import { profileFullName } from "../utils/userFormat";
import NotificationsModal from "./NotificationsModal";

const ROLE_LABELS = { CLIENT: "Клиент", COACH: "Тренер", ADMIN: "Администратор" };

function NotificationsButton({ unreadCount, onClick }) {
  const hasUnread = Number(unreadCount) > 0;
  return (
    <Button
      variant="icon"
      className="fg-bell"
      onClick={onClick}
      aria-label={
        hasUnread ? `Уведомления, непрочитано: ${unreadCount}` : "Уведомления, нет новых"
      }
    >
      <IconBell size={24} />
      {hasUnread ? <span className="fg-bell__dot" aria-hidden="true" /> : null}
    </Button>
  );
}

/**
 * Общий каркас кабинетов: шапка, меню, уведомления, сообщение об ошибке.
 *
 * Десктоп (≥1024 px): постоянное боковое меню sidebar, аккаунт и «Выйти» — справа в шапке.
 * Телефон: выдвижное меню drawer и нижнее меню tabs.
 * Пункты меню: { id, label, icon, active, onClick, badge }.
 */
export default function CabinetLayout({
  user,
  variant,
  title,
  isCompact,
  sidebar,
  drawer,
  tabs,
  activeTab,
  onTabChange,
  onBack,
  onLogout,
  error,
  setError,
  modals = null,
  children,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notifications = useNotifications();
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeNotifications = useCallback(() => setNotificationsOpen(false), []);
  const fullName = profileFullName(user);

  useEffect(() => {
    if (!isCompact) setMenuOpen(false);
  }, [isCompact]);

  function openNotifications() {
    setNotificationsOpen(true);
    setError("");
    notifications.openAndMarkRead();
  }

  return (
    <div className={`app app--dashboard app--${variant}-mobile app--mx${isCompact ? "" : " app--desktop"}`}>
      <a className="skip-link" href="#main-content">
        Перейти к содержимому
      </a>
      {!isCompact ? (
        <AppSidebar
          sections={sidebar}
          onBrandClick={() => onTabChange(tabs[0].id)}
        />
      ) : null}
      <TopBar
        showMenu
        menuOpen={menuOpen}
        onMenuClick={isCompact ? () => setMenuOpen((open) => !open) : undefined}
        onBack={onBack}
        desktopTitle={title}
        rightSlot={
          <div className="dashboard-top-actions">
            <NotificationsButton unreadCount={notifications.unreadCount} onClick={openNotifications} />
            {!isCompact ? (
              <HeaderAccount name={fullName} roleLabel={ROLE_LABELS[user.roles[0]] || ""} onLogout={onLogout} />
            ) : null}
          </div>
        }
      />

      {isCompact ? (
        <>
          <MobileDrawer
            open={menuOpen}
            onClose={closeMenu}
            title="Меню"
            footer={
              <div className="drawer-footer-user">
                <p className="drawer-footer-email">{fullName}</p>
                <p className="muted drawer-footer-roles">{user.email}</p>
                <button
                  type="button"
                  className="drawer-footer-logout btn btn--secondary"
                  onClick={() => {
                    closeMenu();
                    onLogout();
                  }}
                >
                  Выйти
                </button>
              </div>
            }
          >
            <nav className="drawer-nav" aria-label="Разделы">
              {drawer.map((section) => (
                <DrawerSection key={section.heading} section={section} onNavigate={closeMenu} />
              ))}
            </nav>
          </MobileDrawer>
          <BottomNav items={tabs} activeId={activeTab} onChange={onTabChange} />
        </>
      ) : null}

      {notificationsOpen ? (
        <NotificationsModal items={notifications.items} onClose={closeNotifications} />
      ) : null}
      {modals}

      {error ? (
        <div className="error-box" role="alert">
          {error}
        </div>
      ) : null}

      <main className="app-main" id="main-content">
        <section className="grid main one-column">{children}</section>
      </main>
    </div>
  );
}

function DrawerSection({ section, onNavigate }) {
  return (
    <>
      <p className="drawer-nav-heading">{section.heading}</p>
      {section.items.map(({ id, label, icon: Icon, active, onClick, badge }) => (
        <DrawerNavButton
          key={id}
          active={active}
          icon={<Icon size={20} active={active} />}
          badge={badge}
          onClick={() => {
            onNavigate();
            onClick();
          }}
        >
          {label}
        </DrawerNavButton>
      ))}
    </>
  );
}
