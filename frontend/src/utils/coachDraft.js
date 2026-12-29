/** Черновик профиля тренера: им пользуются и сам тренер, и администратор. */
export function emptyCoachCardDraft(coach = {}) {
  return {
    firstName: coach.firstName || "",
    lastName: coach.lastName || "",
    age: coach.age != null ? String(coach.age) : "",
    achievements: coach.achievements || "",
    photoFile: null,
  };
}

export function coachDraftToForm(draft) {
  const form = new FormData();
  for (const field of ["firstName", "lastName", "age", "achievements"]) form.append(field, draft[field] || "");
  if (draft.photoFile) form.append("photo", draft.photoFile);
  return form;
}
