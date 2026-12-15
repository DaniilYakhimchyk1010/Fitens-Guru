import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNativeBack } from "../../native";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const CLOSE_MS = 200; // = --motion-base

let scrollLocks = 0;
function lockScroll() {
  scrollLocks += 1;
  if (scrollLocks === 1) document.body.style.overflow = "hidden";
}
function unlockScroll() {
  scrollLocks = Math.max(0, scrollLocks - 1);
  if (scrollLocks === 0) document.body.style.overflow = "";
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Общая основа шторки и диалога (DESIGN_RULES.md, 5.4 и 11):
 * портал в body, затемнение, блокировка прокрутки страницы, фокус внутри слоя,
 * закрытие по Esc и тапу по затемнению, возврат фокуса на кнопку, которая открыла слой,
 * анимация закрытия.
 */
export default function Layer({
  open,
  onClose,
  kind,
  dismissible = true,
  initialFocusRef,
  role = "dialog",
  labelledBy,
  describedBy,
  panelClassName,
  panelRef: externalPanelRef,
  children,
}) {
  // Android «Назад» закрывает открытый слой, как Esc (DESIGN_RULES.md, 8.1).
  useNativeBack(Boolean(open), () => {
    if (dismissible) onClose?.();
  });
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);
  const panelRef = useRef(null);
  const returnFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
      return undefined;
    }
    if (!rendered) return undefined;
    setClosing(true);
    const timer = setTimeout(
      () => {
        setRendered(false);
        setClosing(false);
      },
      prefersReducedMotion() ? 0 : CLOSE_MS
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!rendered) return undefined;
    returnFocusRef.current = document.activeElement;
    lockScroll();
    const panel = panelRef.current;
    const target = initialFocusRef?.current || panel?.querySelector(FOCUSABLE) || panel;
    target?.focus({ preventScroll: true });
    return () => {
      unlockScroll();
      const back = returnFocusRef.current;
      if (back && typeof back.focus === "function" && document.contains(back)) back.focus({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rendered]);

  if (!rendered) return null;

  function handleKeyDown(event) {
    if (event.key === "Escape" && dismissible) {
      event.stopPropagation();
      onCloseRef.current?.();
      return;
    }
    if (event.key !== "Tab") return;
    const items = [...(panelRef.current?.querySelectorAll(FOCUSABLE) || [])].filter((el) => el.offsetParent !== null);
    if (!items.length) {
      event.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function setPanel(node) {
    panelRef.current = node;
    if (externalPanelRef) externalPanelRef.current = node;
  }

  return createPortal(
    <div className={`ui-layer ui-layer--${kind}${closing ? " is-closing" : ""}`} onKeyDown={handleKeyDown}>
      <div className="ui-backdrop" aria-hidden="true" onClick={dismissible ? () => onCloseRef.current?.() : undefined} />
      <div
        ref={setPanel}
        className={panelClassName}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
