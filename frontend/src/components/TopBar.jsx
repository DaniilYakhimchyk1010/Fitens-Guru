import { useEffect, useRef } from "react";
import { getTelegramWebApp, isTelegramEnvironment } from "../telegram";
import { useNativeBack } from "../native";
import Button from "./ui/Button";

function IconMenu() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function IconBack() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}

/**
 * Системная кнопка «Назад» Telegram вместо нашей стрелки (DESIGN_RULES.md, 12).
 * Возвращает true, если кнопка Telegram показана.
 */
function useTelegramBackButton(onBack) {
  const backButton = getTelegramWebApp()?.BackButton;
  // Скрипт Telegram подключён всегда, поэтому BackButton есть и в обычном браузере — проверяем среду.
  const supported = isTelegramEnvironment() && Boolean(backButton && typeof backButton.show === "function");
  const latest = useRef(onBack);
  latest.current = onBack;
  const enabled = supported && Boolean(onBack);
  // Обработчик регистрируем один раз на время показа: onBack может меняться каждый рендер.
  useEffect(() => {
    if (!enabled) return undefined;
    const handler = () => latest.current?.();
    backButton.onClick(handler);
    backButton.show();
    return () => {
      backButton.offClick(handler);
      backButton.hide();
    };
  }, [enabled, backButton]);
  return enabled;
}

/**
 * Мобильная шапка (DESIGN_RULES.md, 5.1): 56 px, слева меню или «назад» (не одновременно),
 * заголовок в одну строку, справа не больше двух действий.
 */
function MobileHeader({ title, onBack, menuOpen, onMenuClick, rightSlot }) {
  const telegramBack = useTelegramBackButton(onBack);
  useNativeBack(Boolean(onBack), onBack);
  let lead = null;
  if (onBack) {
    lead = telegramBack ? null : (
      <Button variant="icon" aria-label="Назад" onClick={onBack}>
        <IconBack />
      </Button>
    );
  } else if (onMenuClick) {
    lead = (
      <Button
        variant="icon"
        aria-label={menuOpen ? "Закрыть меню" : "Открыть меню"}
        aria-expanded={menuOpen}
        aria-controls="mobile-drawer"
        onClick={onMenuClick}
      >
        <IconMenu />
      </Button>
    );
  }
  return (
    <header className={`fg-header${lead ? "" : " fg-header--no-lead"}`} role="banner">
      {lead ? <div className="fg-header__lead">{lead}</div> : null}
      <h1 className="fg-header__title">{title}</h1>
      {rightSlot ? <div className="fg-header__actions">{rightSlot}</div> : null}
    </header>
  );
}

function TopBar({
  showMenu = false,
  menuOpen = false,
  onMenuClick,
  onBack,
  rightSlot = null,
  desktopTitle = "",
  desktopSubtitle = "",
  showBrandLogo = true,
}) {
  if (showMenu) {
    return (
      <MobileHeader
        title={desktopTitle}
        onBack={onBack}
        menuOpen={menuOpen}
        onMenuClick={onMenuClick}
        rightSlot={rightSlot}
      />
    );
  }

  return (
    <header className={`topbar topbar--desktop${rightSlot ? " topbar--with-actions" : ""}`} role="banner">
      <div className="topbar-brand-block">
        {showBrandLogo ? (
          <img className="brand-logo" src="/logo-fitnes-guru.jpg" alt="fitnes guru" width={64} height={64} />
        ) : null}
        <div className="topbar-greeting">
          <p className="brand-wordmark">
            fitnes <em>guru</em>
          </p>
          <div className="topbar-title-row">
            <h1>
              {desktopSubtitle && desktopTitle
                ? `${desktopSubtitle}, ${desktopTitle}`
                : desktopTitle || desktopSubtitle || ""}
            </h1>
          </div>
        </div>
      </div>

      {rightSlot ? <div className="topbar-actions">{rightSlot}</div> : null}
    </header>
  );
}

export default TopBar;
