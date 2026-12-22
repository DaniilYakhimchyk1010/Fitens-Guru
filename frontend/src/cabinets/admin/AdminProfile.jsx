import { useSettingsForm } from "../../hooks/useSettingsForm";
import { profileFullName, profileInitials } from "../../utils/userFormat";
import PasswordFields from "../PasswordFields";

export default function AdminProfile({ user, onUserChange, setError, onLogout }) {
  const form = useSettingsForm({ user, onUserChange, setError });
  const { draft, update } = form;
  return (
    <div className="admin-profile-panel" id="app-section-admin-profile">
      <header className="admin-profile-panel__head">
        <div className="admin-profile-panel__avatar" aria-hidden="true">
          {profileInitials(user)}
        </div>
        <div>
          <h2 className="admin-profile-panel__name">{profileFullName(user)}</h2>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            {user.email}
          </p>
          <span className="profile-hero__badge">Администратор</span>
        </div>
      </header>
      <form className="form admin-profile-panel__form" onSubmit={form.save}>
        <label className="form-field">
          <span>Имя</span>
          <input
            required
            value={draft.firstName}
            autoComplete="given-name"
            onChange={(e) => update({ firstName: e.target.value })}
          />
        </label>
        <label className="form-field">
          <span>Фамилия</span>
          <input
            required
            value={draft.lastName}
            autoComplete="family-name"
            onChange={(e) => update({ lastName: e.target.value })}
          />
        </label>
        <label className="form-field admin-profile-panel__full">
          <span>Электронная почта</span>
          <input
            type="email"
            required
            value={draft.email}
            autoComplete="email"
            onChange={(e) => update({ email: e.target.value })}
          />
        </label>
        <PasswordFields form={form} fullClass="admin-profile-panel__full" />
        <div className="admin-profile-panel__actions admin-profile-panel__full">
          <button type="submit" disabled={form.saving}>
            {form.saving ? "Сохранение…" : "Сохранить"}
          </button>
          <button type="button" className="danger-btn profile-logout-btn" onClick={onLogout}>
            Выйти из аккаунта
          </button>
        </div>
      </form>
    </div>
  );
}
