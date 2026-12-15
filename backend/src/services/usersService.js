const usersRepository = require("../repositories/usersRepository");
const coachProfilesRepository = require("../repositories/coachProfilesRepository");
const bcrypt = require("bcryptjs");
const { assertReasonableBirthDateForRegistration } = require("../utils/birthDateAge");
const { normalizeMediaUrl } = require("../utils/mediaUrl");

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
    const error = new Error("email, password, firstName, lastName are required");
    error.statusCode = 400;
    throw error;
  }

  const passwordHash = await bcrypt.hash(data.password, 10);

  const birthRaw = String(data.birthDate || "").trim().slice(0, 10);
  if (!birthRaw) {
    const error = new Error("Укажите дату рождения в формате ГГГГ-ММ-ДД");
    error.statusCode = 400;
    throw error;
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
    const error = new Error("userId and roleCode are required");
    error.statusCode = 400;
    throw error;
  }

  const normalizedRole = String(data.roleCode).toUpperCase();
  if (!["CLIENT", "COACH", "ADMIN"].includes(normalizedRole)) {
    const error = new Error("Only CLIENT, COACH or ADMIN roles can be assigned");
    error.statusCode = 400;
    throw error;
  }

  if (Number(data.userId) === Number(data.actorUserId)) {
    const error = new Error("Нельзя изменить свою роль");
    error.statusCode = 400;
    throw error;
  }

  const result = await usersRepository.setRoleForUser(Number(data.userId), normalizedRole);
  if (normalizedRole === "COACH") {
    await coachProfilesRepository.ensureCoachProfileRow(Number(data.userId));
  }
  return result;
}

async function deleteUser(data) {
  if (!data.userId) {
    const error = new Error("userId is required");
    error.statusCode = 400;
    throw error;
  }

  if (Number(data.userId) === Number(data.actorUserId)) {
    const error = new Error("Нельзя удалить самого себя");
    error.statusCode = 400;
    throw error;
  }

  const deleted = await usersRepository.deleteUserById(Number(data.userId));
  if (!deleted) {
    const error = new Error("User not found");
    error.statusCode = 404;
    throw error;
  }

  return { success: true };
}

module.exports = {
  listUsers,
  createUser,
  assignUserRole,
  deleteUser,
};
