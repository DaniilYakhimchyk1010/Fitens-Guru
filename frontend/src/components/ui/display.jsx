import { useEffect, useState } from "react";

/** Статус-бейдж (7.6). Статус всегда подписан словом — цвет только дополняет. */
export function StatusBadge({ tone = "neutral", children, className }) {
  return <span className={["ui-badge", `ui-badge--${tone}`, className].filter(Boolean).join(" ")}>{children}</span>;
}

function initialsOf(name) {
  return (
    String(name || "")
      .trim()
      .split(/\s+/)
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

/** Аватар: фото или инициалы — без стоковых заглушек (раздел 9). */
export function Avatar({ src, name, size = 44 }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return (
    <span className="ui-avatar" style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }} aria-hidden="true">
      {src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} /> : initialsOf(name)}
    </span>
  );
}

/**
 * Строка списка (7.4): клиенты, тренеры, платежи. Если передан onClick или href,
 * нажимается вся строка и справа появляется «›».
 */
export function ListRow({ leading, title, subtitle, meta, trailing, onClick, href, chevron, className, ...rest }) {
  const interactive = Boolean(onClick || href);
  const showChevron = chevron ?? interactive;
  const content = (
    <>
      {leading ? <span className="ui-list-row__lead">{leading}</span> : null}
      <span className="ui-list-row__body">
        <span className="ui-list-row__title">{title}</span>
        {subtitle ? <span className="ui-list-row__subtitle">{subtitle}</span> : null}
        {meta ? <span className="ui-list-row__meta">{meta}</span> : null}
      </span>
      {trailing || showChevron ? (
        <span className="ui-list-row__trail">
          {trailing}
          {showChevron ? (
            <span className="ui-list-row__chevron" aria-hidden="true">
              ›
            </span>
          ) : null}
        </span>
      ) : null}
    </>
  );
  const classes = ["ui-list-row", interactive ? "ui-raw" : null, className].filter(Boolean).join(" ");
  if (href) {
    return (
      <a href={href} className={classes} onClick={onClick} {...rest}>
        {content}
      </a>
    );
  }
  if (onClick) {
    return (
      <button type="button" className={classes} onClick={onClick} {...rest}>
        {content}
      </button>
    );
  }
  return (
    <div className={classes} {...rest}>
      {content}
    </div>
  );
}

/** Пустое состояние (7.8): что здесь будет → почему пусто → кнопка следующего шага. */
export function EmptyState({ icon, title, text, action }) {
  return (
    <div className="ui-empty">
      {icon ? <span className="ui-empty__icon">{icon}</span> : null}
      <p className="ui-empty__title">{title}</p>
      {text ? <p className="ui-empty__text">{text}</p> : null}
      {action ? <div className="ui-empty__action">{action}</div> : null}
    </div>
  );
}

/** Скелетон (7.9). */
export function Skeleton({ width = "100%", height, variant = "block", className }) {
  const style = { width, height: height ?? (variant === "text" ? undefined : 48) };
  if (variant === "circle") style.height = style.width;
  return (
    <span
      className={["ui-skeleton", variant !== "block" ? `ui-skeleton--${variant}` : null, className].filter(Boolean).join(" ")}
      style={style}
      aria-hidden="true"
    />
  );
}

/** Скелетон списка: форма будущих строк. Читалке экрана сообщает «Загрузка». */
export function SkeletonList({ rows = 3, avatar = true, label = "Загрузка" }) {
  return (
    <div role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <div className="ui-skeleton-row" key={i}>
          {avatar ? <Skeleton variant="circle" width={44} /> : null}
          <div className="ui-skeleton-row__body">
            <Skeleton variant="text" width={`${60 - i * 7}%`} />
            <Skeleton variant="text" width={`${85 - i * 9}%`} />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * true, только если загрузка идёт дольше delay мс: быстрые ответы не «мигают» скелетоном (7.9).
 */
export function useDelayedLoading(loading, delay = 300) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!loading) {
      setShow(false);
      return undefined;
    }
    const timer = setTimeout(() => setShow(true), delay);
    return () => clearTimeout(timer);
  }, [loading, delay]);
  return show;
}

/** Полоска перезагрузки под шапкой, когда содержимое уже показано (7.9). */
export function LoadingBar({ active }) {
  return active ? <div className="ui-loading-bar" role="progressbar" aria-label="Обновление" /> : null;
}
