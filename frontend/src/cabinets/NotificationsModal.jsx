import PushToggle from "../components/PushToggle";
import ModalCard from "./ModalCard";

export default function NotificationsModal({ items, onClose }) {
  return (
    <ModalCard
      id="notifications-modal-title"
      title="Уведомления"
      closeClass="settings-modal-close--danger"
      bodyClass="notifications-modal-body"
      onClose={onClose}
    >
      <PushToggle />
      {items.length === 0 ? (
        <p className="muted">Уведомлений пока нет.</p>
      ) : (
        <ul className="notifications-modal-list">
          {items.map((n) => (
            <li key={n.id} className="notifications-modal-item">
              <p className="notifications-modal-text">{n.body}</p>
              <p className="muted notifications-modal-date">
                {n.created_at
                  ? new Date(n.created_at).toLocaleString("ru-RU", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </ModalCard>
  );
}
