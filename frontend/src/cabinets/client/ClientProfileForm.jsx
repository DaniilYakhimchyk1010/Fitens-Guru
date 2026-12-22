import { normalizeMediaUrl } from "../../utils/mediaUrl";
import { localIsoDate } from "../../utils/workoutCalendar";

export default function ClientProfileForm({ profile, draft, initials, saving, onDraftChange, onSave }) {
  return (
    <div className="coach-profile-flat client-profile" id="app-section-client-profile">
      <aside className="coach-profile-flat__photo">
        <label className="coach-profile-flat__photo-box">
          {normalizeMediaUrl(profile?.photoUrl) ? (
            <img src={normalizeMediaUrl(profile.photoUrl)} alt="" />
          ) : (
            <span className="coach-profile-flat__photo-placeholder" aria-hidden="true">
              {initials}
            </span>
          )}
          <input
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            aria-label="Загрузить фото"
            onChange={(e) => onDraftChange({ photoFile: e.target.files?.[0] || null })}
          />
        </label>
        <p className="client-profile__photo-hint">
          {draft.photoFile ? "Фото выбрано. Сохраните изменения" : "Изменить фото"}
        </p>
      </aside>
      <div className="coach-profile-flat__main">
        <form
          className="coach-profile-flat__form"
          onSubmit={onSave}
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
            <span>Дата рождения</span>
            <input
              type="date"
              required
              max={localIsoDate(new Date())}
              value={draft.birthDate}
              onChange={(e) => onDraftChange({ birthDate: e.target.value })}
            />
          </label>
          <label className="form-field">
            <span>Рост, см</span>
            <input
              type="number"
              min={100}
              max={250}
              step="0.1"
              value={draft.heightCm}
              onChange={(e) => onDraftChange({ heightCm: e.target.value })}
            />
          </label>
          <label className="form-field">
            <span>Вес, кг</span>
            <input
              type="number"
              min={30}
              max={300}
              step="0.1"
              value={draft.weightKg}
              onChange={(e) => onDraftChange({ weightKg: e.target.value })}
            />
          </label>
          <label className="form-field coach-profile-flat__full">
            <span>Цель тренировок</span>
            <textarea
              rows={3}
              value={draft.trainingGoal}
              onChange={(e) => onDraftChange({ trainingGoal: e.target.value })}
            />
          </label>
          <div className="coach-profile-flat__actions">
            <button type="submit" disabled={saving}>
              {saving ? "Сохранение…" : "Сохранить"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
