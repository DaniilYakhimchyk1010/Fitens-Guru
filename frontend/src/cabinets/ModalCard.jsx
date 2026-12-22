import { useEscape } from "../hooks/useEscape";

/** Окно поверх страницы: закрывается крестиком, нажатием на фон и клавишей Esc. */
export default function ModalCard({ id, title, onClose, closeClass = "", bodyClass = "", children }) {
  useEscape(onClose);
  return (
    <div className="settings-modal-root" role="presentation">
      <div className="settings-modal-backdrop" role="presentation" onClick={onClose} />
      <div className="settings-modal-dialog card" role="dialog" aria-modal="true" aria-labelledby={id}>
        <div className="settings-modal-head">
          <h2 id={id}>{title}</h2>
          <button
            type="button"
            className={`settings-modal-close${closeClass ? ` ${closeClass}` : ""}`}
            aria-label="Закрыть"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className={`settings-modal-body${bodyClass ? ` ${bodyClass}` : ""}`}>{children}</div>
      </div>
    </div>
  );
}
