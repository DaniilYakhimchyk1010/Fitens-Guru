/** Черновик профиля тренера: им пользуются и сам тренер, и администратор. */
export function emptyCoachCardDraft(coach = {}) {
  return {
    firstName: coach.firstName || "",
    lastName: coach.lastName || "",
    ageYears: coach.ageYears != null ? String(coach.ageYears) : "",
    achievements: coach.achievements || "",
    photoFile: null,
  };
}

export function coachDraftToForm(draft) {
  const form = new FormData();
  for (const field of ["firstName", "lastName", "ageYears", "achievements"]) form.append(field, draft[field] || "");
  if (draft.photoFile) form.append("photo", draft.photoFile);
  return form;
}
