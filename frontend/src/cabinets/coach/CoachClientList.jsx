import { formatFullName } from "../../utils/userFormat";

export default function CoachClientList({ clients, selectedId, onToggle }) {
  if (clients.length === 0) return <p className="muted">Клиентов пока нет.</p>;
  return (
    <ul className="coach-clients-grid">
      {clients.map((client) => {
        const fullName = formatFullName(client);
        const initials = (
          [client.first_name, client.last_name]
            .map((x) => (x != null ? String(x).trim() : ""))
            .filter(Boolean)
            .map((x) => x[0])
            .join("") ||
          String(client.email || "?").slice(0, 1)
        ).toUpperCase();
        const isOpen =
          String(selectedId) === String(client.id);
        return (
          <li key={client.id}>
            <button
              type="button"
              className={`coach-client-card${isOpen ? " is-active" : ""}`}
              onClick={() => onToggle(client.id)}
              aria-pressed={isOpen}
            >
              <span className="coach-client-card__avatar" aria-hidden="true">
                {initials.slice(0, 2)}
              </span>
              <span className="coach-client-card__name">
                {fullName || client.email}
              </span>
              {fullName ? (
                <span className="coach-client-card__email muted">
                  {client.email}
                </span>
              ) : null}
              <span className="coach-client-card__action">
                {isOpen ? "Закрыть" : "Открыть"}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
