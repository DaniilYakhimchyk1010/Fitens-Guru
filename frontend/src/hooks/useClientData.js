import { useEffect, useState } from "react";
import { api } from "../api/client";

// До ответа сервера ничего не открываем, чтобы форма своего плана не мелькала у клиента с тренером.
const NO_ACCESS = { selfPlan: false, coach: false, chat: false, nutrition: false };

const draftFromProfile = (profile) => ({
  firstName: profile?.firstName || "",
  lastName: profile?.lastName || "",
  birthDate: profile?.birthDate ? String(profile.birthDate).slice(0, 10) : "",
  trainingGoal: profile?.trainingGoal || "",
  heightCm: profile?.heightCm != null ? String(profile.heightCm) : "",
  weightKg: profile?.weightKg != null ? String(profile.weightKg) : "",
  photoFile: null,
});

/** Данные кабинета клиента: план, дни тренировок, замеры, профиль и доступ по тарифу. */
export function useClientData({ onUserChange, setError }) {
  const [todos, setTodos] = useState([]);
  const [trainingDays, setTrainingDays] = useState([]);
  const [metrics, setMetrics] = useState([]);
  const [exercises, setExercises] = useState([]);
  const [access, setAccess] = useState(NO_ACCESS);
  const [profile, setProfile] = useState(null);
  const [profileDraft, setProfileDraft] = useState(() => draftFromProfile(null));
  const [profileSaving, setProfileSaving] = useState(false);

  function applyProfile(next) {
    setProfile(next);
    setProfileDraft(draftFromProfile(next));
  }

  async function reload() {
    try {
      setError("");
      const [nextMetrics, nextDays, nextProfile, nextTodos] = await Promise.all([
        api.getMetrics(),
        api.getTrainingDays(),
        api.getMyClientProfile(),
        api.getWorkoutTodos(),
      ]);
      setMetrics(nextMetrics);
      setTrainingDays(nextDays);
      setTodos(nextTodos);
      applyProfile(nextProfile);
    } catch (err) {
      setError(err.message);
    }
  }

  /** Чат, питание и свой план зависят от тарифа текущего тренера. */
  async function reloadAccess() {
    try {
      const data = await api.getMyAccess();
      setAccess({ ...NO_ACCESS, ...(data?.features || {}) });
    } catch {
      setAccess(NO_ACCESS);
    }
  }

  useEffect(() => {
    reload();
    reloadAccess();
    api
      .getExercises()
      .then((list) => setExercises(list || []))
      .catch((err) => setError(err.message));
  }, []);

  async function saveProfile(e) {
    e.preventDefault();
    try {
      setError("");
      setProfileSaving(true);
      const formData = new FormData();
      for (const field of ["firstName", "lastName", "birthDate", "trainingGoal"]) {
        formData.append(field, profileDraft[field]);
      }
      // Только изменённые: иначе старое значение из открытой формы стало бы новым замером.
      for (const field of ["heightCm", "weightKg"]) {
        const value = profileDraft[field];
        if (value && Number(value) !== profile?.[field]) formData.append(field, value);
      }
      if (profileDraft.photoFile) formData.append("photo", profileDraft.photoFile);
      const updated = await api.updateMyClientProfile(formData);
      applyProfile(updated);
      onUserChange((prev) => ({
        ...prev,
        firstName: updated.firstName || prev.firstName,
        lastName: updated.lastName || prev.lastName,
        birthDate: updated.birthDate || prev.birthDate,
      }));
      // Рост и вес из профиля попадают в замеры: обновляем «Прогресс».
      setMetrics(await api.getMetrics());
    } catch (err) {
      setError(err.message);
    } finally {
      setProfileSaving(false);
    }
  }

  return {
    todos,
    trainingDays,
    metrics,
    exercises,
    access,
    profile,
    profileDraft,
    updateProfileDraft: (patch) => setProfileDraft((prev) => ({ ...prev, ...patch })),
    profileSaving,
    saveProfile,
    reload,
    reloadAccess,
  };
}
