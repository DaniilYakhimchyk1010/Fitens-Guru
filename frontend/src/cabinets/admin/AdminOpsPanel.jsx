import { useState } from "react";
import { AdminUserCard } from "../../components/AdminUserDetailModal";
import { formatUserListLabel } from "../../utils/userFormat";
import AdminCoachGrid from "./AdminCoachGrid";
import { matchesQuery, userPhoto, withRole } from "./adminUsers";

const TABS = [
  { id: "coaches", label: "Тренеры" },
  { id: "users", label: "Клиенты" },
  { id: "exercises", label: "Упражнения" },
];
const NO_PAIR = { coachId: "", clientId: "" };

/** «свободно мест: 3» или «мест нет (10/10)»: при набранном лимите сервер вернёт 409. */
function capacityLabel(capacity) {
  if (!capacity) return "";
  return capacity.isBusy
    ? `, мест нет (${capacity.activeClients}/${capacity.limit})`
    : `, свободно мест: ${capacity.slotsLeft}`;
}

/** «Управление»: назначение тренера, карточки тренеров и клиентов, библиотека упражнений. */
export default function AdminOpsPanel({ data, tab, onTabChange, query, onOpenUser, onOpenCoach, onOpenLibrary }) {
  const [pair, setPair] = useState(NO_PAIR);
  const clients = withRole(data.users, "CLIENT");
  const foundClients = clients.filter((user) => matchesQuery(user, query));

  async function handleAssign(e) {
    e.preventDefault();
    if (await data.assignCoach(pair)) setPair(NO_PAIR);
  }

  return (
    <div className="admin-console__ops admin-console__ops--tabbed" aria-label="Управление">
      <div className="coach-workspace-tabs admin-ops-tabs" role="tablist" aria-label="Разделы управления">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`coach-workspace-tabs__btn${tab === item.id ? " is-active" : ""}`}
            onClick={() => {
              onTabChange(item.id);
              if (item.id === "exercises") onOpenLibrary();
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "coaches" ? (
        <>
          <section className="admin-action-card" aria-labelledby="admin-section-coach">
            <h3 id="admin-section-coach" className="admin-panel-section-title">
              Назначить тренера клиенту
            </h3>
            <form className="form admin-assign-coach-form" onSubmit={handleAssign}>
              <label className="form-field">
                <select
                  required
                  aria-label="Клиент"
                  value={pair.clientId}
                  onChange={(e) => setPair({ ...pair, clientId: e.target.value })}
                >
                  <option value="">Выберите клиента</option>
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {formatUserListLabel(client)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <select
                  required
                  aria-label="Тренер"
                  value={pair.coachId}
                  onChange={(e) => setPair({ ...pair, coachId: e.target.value })}
                >
                  <option value="">Выберите тренера</option>
                  {withRole(data.users, "COACH").map((coach) => {
                    const capacity = data.coachById(coach.id)?.capacity;
                    return (
                      <option key={coach.id} value={coach.id} disabled={Boolean(capacity?.isBusy)}>
                        {formatUserListLabel(coach)}
                        {capacityLabel(capacity)}
                      </option>
                    );
                  })}
                </select>
              </label>
              <button type="submit">Назначить</button>
            </form>
          </section>

          <section className="admin-action-card admin-console__ops-full" aria-labelledby="admin-section-coach-cards">
            <h3 id="admin-section-coach-cards" className="admin-panel-section-title">
              Карточки тренеров
            </h3>
            <AdminCoachGrid coaches={data.coaches} onOpen={onOpenCoach} />
          </section>
        </>
      ) : null}

      {tab === "users" ? (
        <section className="admin-action-card admin-console__ops-full" aria-labelledby="admin-section-user-cards">
          <h3 id="admin-section-user-cards" className="admin-panel-section-title">
            Клиенты
          </h3>
          {foundClients.length === 0 ? (
            <p className="muted">{clients.length === 0 ? "Пока нет клиентов." : "Ничего не найдено."}</p>
          ) : (
            <div className="admin-user-grid">
              {foundClients.map((user) => (
                <AdminUserCard
                  key={user.id}
                  user={user}
                  photoUrl={userPhoto(user, data.coachById)}
                  onOpen={() => onOpenUser(user)}
                />
              ))}
            </div>
          )}
        </section>
      ) : null}

      {tab === "exercises" ? (
        <section className="admin-action-card admin-console__ops-full" aria-labelledby="admin-section-exercises">
          <h3 id="admin-section-exercises" className="admin-panel-section-title">
            Библиотека упражнений
          </h3>
          <button type="button" onClick={onOpenLibrary}>
            Открыть библиотеку
          </button>
        </section>
      ) : null}
    </div>
  );
}
