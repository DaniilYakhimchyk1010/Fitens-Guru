const usersRepository = require("../repositories/usersRepository");
const coachProfilesRepository = require("../repositories/coachProfilesRepository");
const engagementsService = require("./engagementsService");
const bcrypt = require("bcryptjs");
const { assertReasonableBirthDateForRegistration } = require("../utils/birthDateAge");
const { normalizeMediaUrl } = require("../utils/mediaUrl");
const httpError = require("../utils/httpError");

async function listUsers() {
  const rows = await usersRepository.getAllUsers();
  return rows.map((row) => ({
    ...row,
    photoUrl: normalizeMediaUrl(row.photo_url),
    photo_url: normalizeMediaUrl(row.photo_url),
  }));
}

async function createUser(data) {
  if (!data.email || !data.password || !data.firstName || !data.lastName) {
    throw httpError(400, "email, password, firstName, lastName are required");
  }

  const passwordHash = await bcrypt.hash(data.password, 10);

  const birthRaw = String(data.birthDate || "").trim().slice(0, 10);
  if (!birthRaw) {
    throw httpError(400, "Укажите дату рождения в формате ГГГГ-ММ-ДД");
  }
  assertReasonableBirthDateForRegistration(birthRaw);

  return usersRepository.createUser({
    email: data.email.trim().toLowerCase(),
    passwordHash,
    firstName: data.firstName,
    lastName: data.lastName,
    birthDate: birthRaw,
  });
}

async function assignUserRole(data) {
  if (!data.userId || !data.roleCode) {
    throw httpError(400, "userId and roleCode are required");
  }

  const normalizedRole = String(data.roleCode).toUpperCase();
  if (!["CLIENT", "COACH", "ADMIN"].includes(normalizedRole)) {
    throw httpError(400, "Only CLIENT, COACH or ADMIN roles can be assigned");
  }

  if (Number(data.userId) === Number(data.actorUserId)) {
    throw httpError(400, "Нельзя изменить свою роль");
  }

  const result = await usersRepository.setRoleForUser(Number(data.userId), normalizedRole);
  if (normalizedRole === "COACH") {
    await coachProfilesRepository.ensureCoachProfileRow(Number(data.userId));
  }
  // Прежняя роль больше не действует: её сотрудничества и заявки закрываются.
  if (normalizedRole !== "COACH") await engagementsService.closeAllForUser(data.userId, "coach");
  if (normalizedRole !== "CLIENT") await engagementsService.closeAllForUser(data.userId, "client");
  return result;
}

async function deleteUser(data) {
  if (!data.userId) {
    throw httpError(400, "userId is required");
  }

  if (Number(data.userId) === Number(data.actorUserId)) {
    throw httpError(400, "Нельзя удалить самого себя");
  }

  const deleted = await usersRepository.deleteUserById(Number(data.userId));
  if (!deleted) {
    throw httpError(404, "User not found");
  }

  return { success: true };
}

module.exports = {
  listUsers,
  createUser,
  assignUserRole,
  deleteUser,
};
