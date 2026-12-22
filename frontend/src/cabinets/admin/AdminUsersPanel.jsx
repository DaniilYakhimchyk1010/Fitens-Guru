import { useState } from "react";
import { AdminUserCard } from "../../components/AdminUserDetailModal";
import { formatFullName } from "../../utils/userFormat";
import AdminCoachGrid from "./AdminCoachGrid";
import { matchesQuery, userPhoto, withRole } from "./adminUsers";

const ROLE_LABELS = { CLIENT: "Клиент", COACH: "Тренер", ADMIN: "Админ" };

function UserRoles({ roles }) {
  if (!Array.isArray(roles) || roles.length === 0) {
    return <span className="role-chip role-chip--empty">Нет роли</span>;
  }
  return (
    <div className="admin-user-roles">
      {roles.map((code) => (
        <span key={code} className={`role-chip role-chip--${String(code).toLowerCase()}`}>
          {ROLE_LABELS[code] || code}
        </span>
      ))}
    </div>
  );
}

/** Список пользователей: фильтр по роли, смена роли и удаление. */
export default function AdminUsersPanel({
  data,
  currentUser,
  isCompact,
  query,
  roleFilter,
  onRoleFilterChange,
  onOpenUser,
  onOpenCoach,
}) {
  const [roleDrafts, setRoleDrafts] = useState({});
  const { users, coaches } = data;
  const filters = [
    { id: "ALL", label: "Всего", count: users.length },
    { id: "CLIENT", label: "Клиенты", count: withRole(users, "CLIENT").length },
    { id: "COACH", label: "Тренеры", count: withRole(users, "COACH").length },
  ];
  const visibleUsers = (roleFilter === "ALL" ? users : withRole(users, roleFilter)).filter((user) =>
    matchesQuery(user, query)
  );

  return (
    <>
      <div className="admin-console__stats" role="group" aria-label="Фильтр по ролям">
        {filters.map((filter) => (
          <button
            key={filter.id}
            type="button"
            className={`admin-stat admin-stat--btn${roleFilter === filter.id ? " is-active" : ""}`}
            aria-pressed={roleFilter === filter.id}
            onClick={() => onRoleFilterChange(filter.id)}
          >
            <span className="admin-stat__value">{filter.count}</span>
            <span className="admin-stat__label">{filter.label}</span>
          </button>
        ))}
      </div>

      <div className="admin-console__layout admin-console__layout--users-only">
        <section className="admin-console__primary" aria-labelledby="admin-section-users">
          <div className="admin-console__section-head">
            <div>
              <h3 id="admin-section-users" className="admin-panel-section-title">
                Все пользователи
              </h3>
            </div>
          </div>

          {isCompact ? (
            <div className="admin-user-grid admin-user-grid--mx">
              {visibleUsers.map((user) => (
                <AdminUserCard
                  key={user.id}
                  user={user}
                  photoUrl={userPhoto(user, data.coachById)}
                  onOpen={() => onOpenUser(user)}
                />
              ))}
            </div>
          ) : null}
          <div
            className={`history-table-wrap admin-users-table-wrap${
              isCompact ? " admin-users-table-wrap--desktop-only" : ""
            }`}
          >
            <table className="history-table admin-users-table">
              <thead>
                <tr>
                  <th>Пользователь</th>
                  <th>Роль</th>
                  <th>Назначить роль</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {visibleUsers.map((user) => {
                  const isSelf = String(user.id) === String(currentUser.id);
                  const fullName = formatFullName(user);
                  return (
                    <tr
                      key={user.id}
                      className={[
                        "admin-users-table__row--clickable",
                        isSelf ? "admin-users-table__row--self" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      aria-disabled={isSelf ? "true" : undefined}
                      title={
                        isSelf
                          ? "Свой аккаунт здесь изменить нельзя"
                          : "Открыть карточку пользователя"
                      }
                    >
                      <td>
                        <button
                          type="button"
                          className="admin-user-cell admin-user-cell--button"
                          onClick={() => onOpenUser(user)}
                        >
                          <strong
                            className="admin-user-cell__email"
                            title={user.email}
                          >
                            {user.email}
                          </strong>
                          {fullName ? (
                            <span className="muted admin-user-cell__name">
                              {fullName}
                            </span>
                          ) : null}
                        </button>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="admin-users-table__role-hit"
                          onClick={() => onOpenUser(user)}
                          aria-label={`Открыть карточку ${user.email}`}
                        >
                          <UserRoles roles={user.roles} />
                        </button>
                      </td>
                      <td>
                        <select
                          value={roleDrafts[user.id] || ""}
                          aria-label={`Новая роль для ${user.email}`}
                          disabled={isSelf}
                          tabIndex={isSelf ? -1 : undefined}
                          onChange={(e) => setRoleDrafts({ ...roleDrafts, [user.id]: e.target.value })}
                        >
                          <option value="">Выберите роль</option>
                          <option value="CLIENT">Клиент</option>
                          <option value="COACH">Тренер</option>
                          <option value="ADMIN">Администратор</option>
                        </select>
                      </td>
                      <td>
                        <div className="row role-row">
                          <button
                            type="button"
                            disabled={isSelf}
                            tabIndex={isSelf ? -1 : undefined}
                            onClick={() => data.assignRole(user.id, roleDrafts[user.id])}
                          >
                            Сохранить роль
                          </button>
                          <button
                            type="button"
                            className="danger-btn"
                            disabled={isSelf}
                            tabIndex={isSelf ? -1 : undefined}
                            onClick={() => data.deleteUser(user)}
                          >
                            Удалить
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {roleFilter === "COACH" ? (
            <section
              className="admin-action-card"
              aria-labelledby="admin-section-coach-cards-users"
              style={{ marginTop: 16 }}
            >
              <h3 id="admin-section-coach-cards-users" className="admin-panel-section-title">
                Карточки тренеров
              </h3>
              <AdminCoachGrid coaches={coaches} onOpen={onOpenCoach} />
            </section>
          ) : null}
        </section>
      </div>
    </>
  );
}
