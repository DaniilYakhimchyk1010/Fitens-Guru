import { normalizeMediaUrl } from "../../utils/mediaUrl";

export default function CoachProfileForm({ profile, draft, initials, saving, onDraftChange, onSave, onLogout }) {
  return (
    <div className="coach-profile-flat" id="app-section-coach-profile">
      <aside className="coach-profile-flat__photo">
        <label className="coach-profile-flat__photo-box">
          {normalizeMediaUrl(profile.photoUrl) ? (
            <img src={normalizeMediaUrl(profile.photoUrl)} alt="" />
          ) : (
            <span className="coach-profile-flat__photo-placeholder" aria-hidden="true">
              {initials}
            </span>
          )}
          <input
            id="coach-profile-photo"
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            aria-label="Загрузить фото"
            onChange={(e) => onDraftChange({ photoFile: e.target.files?.[0] || null })}
          />
        </label>
        <label className="coach-profile-flat__photo-hint" htmlFor="coach-profile-photo">
          {draft.photoFile ? `Выбрано: ${draft.photoFile.name}` : "Изменить фото"}
        </label>
      </aside>
      <div className="coach-profile-flat__main">
        <form
          className="coach-profile-flat__form"
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
        >
          <label className="form-field">
            <span>Имя</span>
            <input
              required
              value={draft.firstName}
              onChange={(e) => onDraftChange({ firstName: e.target.value })}
            />
          </label>
          <label className="form-field">
            <span>Фамилия</span>
            <input
              required
              value={draft.lastName}
              onChange={(e) => onDraftChange({ lastName: e.target.value })}
            />
          </label>
          <label className="form-field">
            <span>Возраст</span>
            <input
              type="number"
              min={16}
              max={100}
              value={draft.ageYears}
              onChange={(e) => onDraftChange({ ageYears: e.target.value })}
            />
          </label>
          <label className="form-field coach-profile-flat__full">
            <span>Достижения</span>
            <textarea
              rows={4}
              value={draft.achievements}
              onChange={(e) => onDraftChange({ achievements: e.target.value })}
            />
          </label>
          <div className="coach-profile-flat__actions">
            <button
              type="submit"
              disabled={saving}
            >
              {saving
                ? "Сохранение…"
                : "Сохранить"}
            </button>
            <button
              type="button"
              className="danger-btn profile-logout-btn"
              onClick={onLogout}
            >
              Выйти из аккаунта
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
