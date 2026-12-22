import { useSettingsForm } from "../hooks/useSettingsForm";
import ModalCard from "./ModalCard";
import PasswordFields from "./PasswordFields";

/** «Настройки» клиента и тренера: почта и пароль, у тренера ещё имя. */
export default function SettingsModal({ user, onUserChange, setError, onClose, onSaved }) {
  const form = useSettingsForm({
    user,
    onUserChange,
    setError,
    onSaved: async () => {
      await onSaved?.();
      onClose();
    },
  });
  const { draft, update } = form;

  return (
    <ModalCard id="settings-modal-title" title="Настройки" onClose={onClose}>
      <form className="form settings-profile-form" onSubmit={form.save}>
        {!user.roles.includes("CLIENT") ? (
          <>
            <label className="form-field">
              <span>Имя</span>
              <input
                value={draft.firstName}
                autoComplete="given-name"
                onChange={(e) => update({ firstName: e.target.value })}
              />
            </label>
            <label className="form-field">
              <span>Фамилия</span>
              <input
                value={draft.lastName}
                autoComplete="family-name"
                onChange={(e) => update({ lastName: e.target.value })}
              />
            </label>
          </>
        ) : null}
        <label className="form-field">
          <span>Электронная почта</span>
          <input
            type="email"
            value={draft.email}
            autoComplete="email"
            onChange={(e) => update({ email: e.target.value })}
          />
        </label>
        <PasswordFields form={form} />
        <button type="submit" disabled={form.saving}>
          {form.saving ? "Сохранение…" : "Сохранить"}
        </button>
      </form>
    </ModalCard>
  );
}
