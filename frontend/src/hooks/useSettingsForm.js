import { useState } from "react";
import { api } from "../api/client";

const draftFromUser = (user) => ({
  firstName: user.firstName || "",
  lastName: user.lastName || "",
  email: user.email || "",
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
});

/** Форма аккаунта: имя, почта и пароль. Общая для окна «Настройки» и профиля администратора. */
export function useSettingsForm({ user, onUserChange, setError, onSaved }) {
  const [draft, setDraft] = useState(() => draftFromUser(user));
  const [saving, setSaving] = useState(false);
  const isClient = user.roles.includes("CLIENT");
  const needsPassword = Boolean(
    draft.newPassword.trim() || draft.email.trim().toLowerCase() !== String(user.email || "").toLowerCase()
  );

  const update = (patch) => setDraft((prev) => ({ ...prev, ...patch }));

  async function save(e) {
    e.preventDefault();
    setError("");
    if (draft.newPassword.trim() && draft.newPassword !== draft.confirmPassword) {
      setError("Пароли не совпадают");
      return;
    }
    try {
      setSaving(true);
      const payload = {
        email: draft.email.trim(),
        firstName: draft.firstName.trim(),
        lastName: draft.lastName.trim(),
      };
      if (isClient) {
        // Имя и дата рождения клиента меняются в профиле, здесь отправляем прежние.
        payload.firstName = user.firstName || payload.firstName;
        payload.lastName = user.lastName || payload.lastName;
        if (user.birthDate) payload.birthDate = String(user.birthDate).slice(0, 10);
      }
      if (draft.newPassword.trim()) payload.newPassword = draft.newPassword;
      if (needsPassword && draft.currentPassword) payload.currentPassword = draft.currentPassword;
      const updated = await api.patchMe(payload);
      onUserChange(updated);
      setDraft(draftFromUser(updated));
      await onSaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return { user, draft, update, saving, needsPassword, save };
}
