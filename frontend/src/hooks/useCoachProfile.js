import { useEffect, useState } from "react";
import { api } from "../api/client";
import { coachDraftToForm, emptyCoachCardDraft } from "../utils/coachDraft";

/** Свой профиль тренера: имя, фото, возраст, достижения. */
export function useCoachProfile({ user, onUserChange, setError }) {
  const [profile, setProfile] = useState(() => ({ firstName: user.firstName, lastName: user.lastName }));
  const [draft, setDraft] = useState(() => emptyCoachCardDraft(profile));
  const [saving, setSaving] = useState(false);

  function apply(next) {
    setProfile(next);
    setDraft(emptyCoachCardDraft(next));
  }

  useEffect(() => {
    api
      .getMyCoachProfile()
      .then(apply)
      .catch((err) => setError(err.message));
  }, []);

  async function save() {
    try {
      setError("");
      setSaving(true);
      const updated = await api.updateMyCoachProfile(coachDraftToForm(draft));
      apply(updated);
      onUserChange((prev) => ({
        ...prev,
        firstName: updated.firstName || prev.firstName,
        lastName: updated.lastName || prev.lastName,
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return { profile, draft, updateDraft: (patch) => setDraft((prev) => ({ ...prev, ...patch })), saving, save };
}
