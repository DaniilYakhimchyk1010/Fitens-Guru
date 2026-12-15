import { ageFromBirthDate, ruFullYearsLabel } from "../utils/ageLabels";
import { normalizeMediaUrl, userPhotoUrl } from "../utils/mediaUrl";

const ROLE_LABELS = {
  CLIENT: "Клиент",
  COACH: "Тренер",
  ADMIN: "Администратор",
};

function formatShortDateRu(value) {
  if (value == null || value === "") return "—";
  const s = String(value).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "—";
  const [y, mo, d] = s.split("-");
  return `${d}.${mo}.${y}`;
}

function genderLabelRu(gender) {
  const g = String(gender || "").toLowerCase();
  if (g === "male") return "Мужской";
  if (g === "female") return "Женский";
  if (g === "other") return "Другое";
  return "—";
}

export function normalizeAdminUser(user) {
  if (!user) return null;
  const firstName = user.firstName || user.first_name || "";
  const lastName = user.lastName || user.last_name || "";
  const fullName = `${firstName} ${lastName}`.trim();
  const roles = Array.isArray(user.roles) ? user.roles : [];
  const birthDate = user.birthDate || user.birth_date || "";
  const age = ageFromBirthDate(birthDate);
  return {
    id: user.id,
    email: user.email || "",
    firstName,
    lastName,
    fullName: fullName || user.email || "Пользователь",
    roles,
    birthDate,
    age,
    gender: user.gender || "",
    initial: (firstName || fullName || user.email || "?").slice(0, 1).toUpperCase(),
  };
}

export function AdminUserCard({ user, photoUrl, onOpen }) {
  const u = normalizeAdminUser(user);
  if (!u) return null;
  const roleText = u.roles.length
    ? u.roles.map((r) => ROLE_LABELS[r] || r).join(", ")
    : "Без роли";
  const resolvedPhoto = normalizeMediaUrl(photoUrl) || userPhotoUrl(user);
  return (
    <button type="button" className="admin-user-card" onClick={onOpen}>
      <div className="admin-user-card__photo">
        {resolvedPhoto ? (
          <img
            src={resolvedPhoto}
            alt=""
            onError={(e) => {
              e.currentTarget.style.display = "none";
              const fallback = e.currentTarget.nextElementSibling;
              if (fallback) fallback.hidden = false;
            }}
          />
        ) : null}
        <span aria-hidden="true" hidden={Boolean(resolvedPhoto)}>
          {u.initial}
        </span>
      </div>
      <div className="admin-user-card__body">
        <strong className="admin-user-card__name">{u.fullName}</strong>
        <span className="muted admin-user-card__email" title={u.email}>
          {u.email}
        </span>
        <span className="muted">{roleText}</span>
      </div>
    </button>
  );
}

export default function AdminUserDetailModal({
  open,
  user,
  photoUrl,
  onClose,
  onOpenCoachCard,
  onOpenDetails,
}) {
  if (!open) return null;
  const u = normalizeAdminUser(user);
  if (!u) return null;
  const ageLabel = ruFullYearsLabel(u.age);
  const isClient = u.roles.includes("CLIENT");
  const resolvedPhoto = normalizeMediaUrl(photoUrl) || userPhotoUrl(user);

  return (
    <div className="settings-modal-root" role="presentation">
      <div
        className="settings-modal-backdrop"
        role="presentation"
        onClick={onClose}
      />
      <div
        className="settings-modal-dialog settings-modal-dialog--admin-user card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-user-detail-title"
      >
        <div className="settings-modal-head">
          <h2 id="admin-user-detail-title">Пользователь</h2>
          <button
            type="button"
            className="settings-modal-close"
            aria-label="Закрыть"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="settings-modal-body admin-user-detail__body">
          <div className="admin-user-detail__profile">
            <div className="admin-user-detail__photo">
              {resolvedPhoto ? (
                <img
                  src={resolvedPhoto}
                  alt=""
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                    const fallback = e.currentTarget.nextElementSibling;
                    if (fallback) fallback.hidden = false;
                  }}
                />
              ) : null}
              <span aria-hidden="true" hidden={Boolean(resolvedPhoto)}>
                {u.initial}
              </span>
            </div>
            <dl className="admin-user-detail__facts">
              <div>
                <dt>Имя</dt>
                <dd>{u.fullName}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{u.email || "—"}</dd>
              </div>
              <div>
                <dt>Роль</dt>
                <dd>
                  {u.roles.length
                    ? u.roles.map((r) => ROLE_LABELS[r] || r).join(", ")
                    : "—"}
                </dd>
              </div>
              <div>
                <dt>Дата рождения</dt>
                <dd>
                  {formatShortDateRu(u.birthDate)}
                  {ageLabel ? `, ${ageLabel}` : ""}
                </dd>
              </div>
              <div>
                <dt>Пол</dt>
                <dd>{genderLabelRu(u.gender)}</dd>
              </div>
            </dl>
          </div>

          <div className="admin-user-detail__footer">
            {onOpenCoachCard ? (
              <button type="button" onClick={onOpenCoachCard}>
                Карточка тренера
              </button>
            ) : (
              <span />
            )}
            {isClient && onOpenDetails ? (
              <button
                type="button"
                className="admin-user-detail__more-btn"
                onClick={onOpenDetails}
              >
                Подробнее
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
