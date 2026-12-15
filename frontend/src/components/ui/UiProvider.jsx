import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Layer from "./Layer";
import Button from "./Button";

const UiContext = createContext(null);
const TOAST_MS = 4000;
const TOAST_WITH_ACTION_MS = 5000; // «Удалено · Отменить» — даём время передумать (8.5)

function ConfirmDialog({ request, onAnswer }) {
  const titleId = useId();
  const textId = useId();
  const cancelRef = useRef(null);
  const open = Boolean(request?.open);
  const r = request || {};
  return (
    <Layer
      open={open}
      onClose={() => onAnswer(false)}
      kind="dialog"
      role="alertdialog"
      labelledBy={titleId}
      describedBy={r.text ? textId : undefined}
      initialFocusRef={cancelRef}
      panelClassName="ui-dialog"
    >
      <h2 className="ui-dialog__title" id={titleId}>
        {r.title}
      </h2>
      {r.text ? (
        <p className="ui-dialog__text" id={textId}>
          {r.text}
        </p>
      ) : null}
      <div className="ui-dialog__actions">
        <Button ref={cancelRef} variant="secondary" onClick={() => onAnswer(false)}>
          {r.cancelLabel || "Отмена"}
        </Button>
        <Button variant={r.danger ? "danger" : "primary"} onClick={() => onAnswer(true)}>
          {r.confirmLabel}
        </Button>
      </div>
    </Layer>
  );
}

function ToastView({ toast, onDismiss }) {
  if (!toast) return null;
  const isError = toast.tone === "error";
  return createPortal(
    <div className="ui-toast-region">
      <div
        key={toast.id}
        className={`ui-toast${isError ? " ui-toast--error" : ""}`}
        role={isError ? "alert" : "status"}
      >
        <p className="ui-toast__text">{toast.text}</p>
        {toast.action ? (
          <Button
            variant="text"
            onClick={() => {
              toast.action.onClick?.();
              onDismiss(toast.id);
            }}
          >
            {toast.action.label}
          </Button>
        ) : null}
      </div>
    </div>,
    document.body
  );
}

/**
 * Подтверждения и уведомления для всего приложения.
 *   const { confirm, toast } = useUi();
 *   if (await confirm({ title: "Удалить сертификат?", text: "…", confirmLabel: "Удалить", danger: true })) …
 *   toast("Изменения сохранены");
 *   toast("Сертификат удалён", { action: { label: "Отменить", onClick: restore } });
 *   toast("Не удалось сохранить", { tone: "error", action: { label: "Повторить", onClick: retry } });
 */
export function UiProvider({ children }) {
  const [confirmRequest, setConfirmRequest] = useState(null);
  const resolverRef = useRef(null);
  const [currentToast, setCurrentToast] = useState(null);
  const toastTimer = useRef(null);
  const toastSeq = useRef(0);

  const confirm = useCallback((options) => {
    // Новый вопрос закрывает предыдущий ответом «нет».
    resolverRef.current?.(false);
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setConfirmRequest({ ...options, open: true });
    });
  }, []);

  const answer = useCallback((value) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setConfirmRequest((prev) => (prev ? { ...prev, open: false } : prev));
    resolve?.(value);
  }, []);

  const dismissToast = useCallback((id) => {
    setCurrentToast((prev) => (prev && (id == null || prev.id === id) ? null : prev));
  }, []);

  const toast = useCallback(
    (text, { tone = "default", action = null, duration } = {}) => {
      toastSeq.current += 1;
      const id = toastSeq.current;
      clearTimeout(toastTimer.current);
      setCurrentToast({ id, text, tone, action });
      toastTimer.current = setTimeout(() => dismissToast(id), duration ?? (action ? TOAST_WITH_ACTION_MS : TOAST_MS));
      return id;
    },
    [dismissToast]
  );

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const value = useMemo(() => ({ confirm, toast, dismissToast }), [confirm, toast, dismissToast]);

  return (
    <UiContext.Provider value={value}>
      {children}
      <ConfirmDialog request={confirmRequest} onAnswer={answer} />
      <ToastView toast={currentToast} onDismiss={dismissToast} />
    </UiContext.Provider>
  );
}

export function useUi() {
  const ctx = useContext(UiContext);
  if (!ctx) throw new Error("useUi() нужно вызывать внутри <UiProvider>");
  return ctx;
}
