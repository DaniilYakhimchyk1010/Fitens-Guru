import { useId, useRef } from "react";
import Layer from "./Layer";
import Button from "./Button";

const SWIPE_CLOSE_PX = 80;

/**
 * Нижняя шторка (DESIGN_RULES.md, 5.4): быстрое действие без ухода с экрана.
 * Закрывается свайпом вниз за ручку, тапом по затемнению, Esc и кнопкой «Закрыть».
 * С 640 px показывается по центру, как диалог.
 */
export default function Sheet({ open, onClose, title, footer, children, dismissible = true, initialFocusRef }) {
  const titleId = useId();
  const panelRef = useRef(null);
  const drag = useRef(null);

  function onPointerDown(event) {
    if (!dismissible) return;
    drag.current = { startY: event.clientY, dy: 0 };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }
  function onPointerMove(event) {
    if (!drag.current || !panelRef.current) return;
    const dy = Math.max(0, event.clientY - drag.current.startY);
    drag.current.dy = dy;
    panelRef.current.style.transition = "none";
    panelRef.current.style.transform = `translateY(${dy}px)`;
  }
  function onPointerUp() {
    const state = drag.current;
    drag.current = null;
    const panel = panelRef.current;
    if (!state || !panel) return;
    panel.style.transition = "transform var(--motion-base) var(--ease-out)";
    panel.style.transform = "";
    if (state.dy > SWIPE_CLOSE_PX) onClose?.();
  }

  return (
    <Layer
      open={open}
      onClose={onClose}
      kind="sheet"
      dismissible={dismissible}
      initialFocusRef={initialFocusRef}
      labelledBy={titleId}
      panelClassName="ui-sheet"
      panelRef={panelRef}
    >
      <div
        className="ui-sheet__grab"
        aria-hidden="true"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      <div className="ui-sheet__head">
        <h2 className="ui-sheet__title" id={titleId}>
          {title}
        </h2>
        {dismissible ? (
          <Button variant="icon" aria-label="Закрыть" onClick={onClose}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </Button>
        ) : null}
      </div>
      <div className="ui-sheet__body">{children}</div>
      {footer ? <div className="ui-sheet__footer">{footer}</div> : null}
    </Layer>
  );
}
