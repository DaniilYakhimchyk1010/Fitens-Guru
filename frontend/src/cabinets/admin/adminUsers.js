export const withRole = (users, role) => users.filter((user) => (user.roles || []).includes(role));

/** Поиск по имени и почте. */
export function matchesQuery(user, query) {
  const q = query.trim().toLowerCase();
  return !q || [user.email, user.first_name, user.last_name].filter(Boolean).join(" ").toLowerCase().includes(q);
}

export const userPhoto = (user, coachById) => user.photoUrl || coachById(user.id)?.photoUrl || null;
