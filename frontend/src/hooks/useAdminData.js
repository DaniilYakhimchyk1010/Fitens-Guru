import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useUi } from "../components/ui";
import { coachDraftToForm, emptyCoachCardDraft } from "../utils/coachDraft";

/** Пользователи, тренеры и упражнения для администратора. */
export function useAdminData({ setError }) {
  const { confirm } = useUi();
  const [users, setUsers] = useState([]);
  const [coaches, setCoaches] = useState([]);
  const [exercises, setExercises] = useState([]);
  /** Несохранённые правки карточек: { id тренера: черновик }. */
  const [coachDrafts, setCoachDrafts] = useState({});
  const [savingCoachId, setSavingCoachId] = useState("");

  async function reload() {
    try {
      setError("");
      const [nextUsers, nextCoaches, nextExercises] = await Promise.all([
        api.getUsers(),
        api.getAdminCoaches(),
        api.getExercises(),
      ]);
      setUsers(nextUsers || []);
      setCoaches(nextCoaches || []);
      setExercises(nextExercises || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    reload();
  }, []);

  const setCoachDraft = (id, draft) => setCoachDrafts((prev) => ({ ...prev, [String(id)]: draft }));
  const coachById = (id) => coaches.find((coach) => Number(coach.id) === Number(id));

  /** Отключённого тренера в списке нет — тогда имя берём из пользователя. */
  function coachDraft(id) {
    const user = users.find((item) => Number(item.id) === Number(id));
    const known = coachById(id) || { firstName: user?.first_name, lastName: user?.last_name };
    return coachDrafts[String(id)] || emptyCoachCardDraft(known);
  }

  function applyCoach(coach) {
    setCoaches((prev) => prev.map((item) => (Number(item.id) === Number(coach.id) ? { ...item, ...coach } : item)));
    setCoachDraft(coach.id, emptyCoachCardDraft(coach));
  }

  async function saveCoach(coachId) {
    try {
      setError("");
      setSavingCoachId(String(coachId));
      const updated = await api.updateCoachAsAdmin(coachId, coachDraftToForm(coachDraft(coachId)));
      applyCoach(updated);
      return updated;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setSavingCoachId("");
    }
  }

  async function assignRole(userId, roleCode) {
    try {
      setError("");
      if (!roleCode) {
        setError("Выберите роль для назначения");
        return;
      }
      const isConfirmed = window.confirm(
        "Сменить роль? Сотрудничества и заявки пользователя в прежней роли будут закрыты, вернуть их нельзя."
      );
      if (!isConfirmed) return;
      await api.assignUserRole(userId, roleCode);
      await reload();
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteUser(user) {
    try {
      setError("");
      const isConfirmed = await confirm({
        title: `Удалить пользователя ${user.email}?`,
        text: "Аккаунт и все его данные будут удалены. Это действие нельзя отменить.",
        confirmLabel: "Удалить пользователя",
        danger: true,
      });
      if (!isConfirmed) return;
      await api.deleteUser(user.id);
      await reload();
    } catch (err) {
      setError(err.message);
    }
  }

  /** Вернёт true, если тренер назначен. */
  async function assignCoach({ coachId, clientId }) {
    try {
      setError("");
      await api.assignClientToCoach(Number(coachId), Number(clientId));
      await reload();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    }
  }

  return {
    users,
    coaches,
    exercises,
    reload,
    coachById,
    coachDraft,
    updateCoachDraft: (id, patch) => setCoachDraft(id, { ...coachDraft(id), ...patch }),
    savingCoachId,
    saveCoach,
    applyCoach,
    assignRole,
    deleteUser,
    assignCoach,
  };
}
