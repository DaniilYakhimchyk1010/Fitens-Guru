const { prisma, toId, toDbDate, toPgRow } = require("../db/prisma");
const httpError = require("../utils/httpError");

/** Поля пользователя, которые нужны слою авторизации (включая хеш пароля). */
const AUTH_USER_SELECT = {
  id: true,
  email: true,
  password_hash: true,
  first_name: true,
  last_name: true,
  birth_date: true,
  gender: true,
  is_active: true,
  created_at: true,
  google_sub: true,
};

/** То, что возвращается после регистрации: без password_hash. */
const CREATED_USER_SELECT = {
  id: true,
  email: true,
  first_name: true,
  last_name: true,
  birth_date: true,
  gender: true,
  is_active: true,
  created_at: true,
  google_sub: true,
};

const DATE_ONLY = ["birth_date"];
const mapUser = (row) => toPgRow(row, DATE_ONLY);

/** Обновляет пользователя и возвращает его; нет записи — null (как прежний UPDATE ... RETURNING). */
async function updateAndReturn(userId, data) {
  const id = toId(userId);
  const { count } = await prisma.users.updateMany({ where: { id }, data });
  if (count === 0) return null;
  return mapUser(await prisma.users.findUnique({ where: { id }, select: AUTH_USER_SELECT }));
}

async function getUserByEmail(email) {
  const user = await prisma.users.findUnique({
    where: { email },
    select: AUTH_USER_SELECT,
  });
  return mapUser(user);
}

async function getUserById(id) {
  const user = await prisma.users.findUnique({
    where: { id: toId(id) },
    select: AUTH_USER_SELECT,
  });
  return mapUser(user);
}

async function getUserByGoogleSub(googleSub) {
  const user = await prisma.users.findUnique({
    where: { google_sub: googleSub },
    select: AUTH_USER_SELECT,
  });
  return mapUser(user);
}

async function linkGoogleSub(userId, googleSub) {
  return updateAndReturn(userId, { google_sub: googleSub, updated_at: new Date() });
}

async function getUserRoles(userId) {
  const links = await prisma.user_roles.findMany({
    where: { user_id: toId(userId) },
    select: { role: { select: { code: true } } },
    orderBy: { role: { code: "asc" } },
  });
  return links.map((link) => link.role.code);
}

/** Активен ли пользователь и его роли; null — пользователь удалён. */
async function getAccess(userId) {
  const user = await prisma.users.findUnique({
    where: { id: toId(userId) },
    select: { is_active: true, user_roles: { select: { role: { select: { code: true } } } } },
  });
  return user && { is_active: user.is_active, roles: user.user_roles.map((link) => link.role.code).sort() };
}

/** Завершает все входы пользователя, кроме текущего. */
async function deleteOtherSessions(userId, currentSid) {
  await prisma.$executeRaw`DELETE FROM user_sessions WHERE sess->>'userId' = ${String(userId)} AND sid <> ${currentSid}`;
}

async function listActiveUserIdsByRole(roleCode) {
  const users = await prisma.users.findMany({
    where: {
      is_active: true,
      user_roles: { some: { role: { code: roleCode } } },
    },
    select: { id: true },
  });
  return users.map((u) => Number(u.id)).filter((id) => Number.isFinite(id) && id > 0);
}

/** Находит роль по коду внутри транзакции; отсутствие роли — ошибка конфигурации БД. */
async function requireRole(tx, roleCode) {
  const role = await tx.roles.findUnique({ where: { code: roleCode }, select: { id: true } });
  if (!role) {
    throw httpError(500, `Роль ${roleCode} не найдена`);
  }
  return role;
}

async function createUserWithClientRole(payload) {
  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.users.create({
      data: {
        email: payload.email,
        password_hash: payload.passwordHash,
        first_name: payload.firstName,
        last_name: payload.lastName,
        birth_date: toDbDate(payload.birthDate || null),
        gender: payload.gender || null,
        google_sub: payload.googleSub || null,
      },
      select: CREATED_USER_SELECT,
    });

    const role = await requireRole(tx, "CLIENT");
    await tx.user_roles.create({ data: { user_id: user.id, role_id: role.id } });

    if (payload.heightCm != null || payload.weightKg != null) {
      const height = payload.heightCm != null ? payload.heightCm : null;
      const weight = payload.weightKg != null ? payload.weightKg : null;
      await tx.client_profiles.upsert({
        where: { user_id: user.id },
        create: { user_id: user.id, height_cm: height, weight_kg: weight, updated_at: new Date() },
        update: {
          // аналог COALESCE(EXCLUDED.x, client_profiles.x): null не затирает значение
          ...(height != null ? { height_cm: height } : {}),
          ...(weight != null ? { weight_kg: weight } : {}),
          updated_at: new Date(),
        },
      });
    }

    return user;
  });
  return mapUser(created);
}

async function createUserWithRole(payload, roleCode) {
  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.users.create({
      data: {
        email: payload.email,
        password_hash: payload.passwordHash,
        first_name: payload.firstName,
        last_name: payload.lastName,
      },
      select: {
        id: true,
        email: true,
        first_name: true,
        last_name: true,
        birth_date: true,
        is_active: true,
        created_at: true,
      },
    });

    const role = await requireRole(tx, roleCode);
    await tx.user_roles.create({ data: { user_id: user.id, role_id: role.id } });
    return user;
  });
  return mapUser(created);
}

/**
 * Самостоятельная регистрация тренера: пользователь + роль COACH + карточка в статусе draft.
 * Всё в одной транзакции — при ошибке не остаётся «полу-тренера» без карточки.
 */
async function createCoachWithDraftCard(payload) {
  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.users.create({
      data: {
        email: payload.email,
        password_hash: payload.passwordHash,
        first_name: payload.firstName,
        last_name: payload.lastName,
      },
      select: CREATED_USER_SELECT,
    });
    const role = await requireRole(tx, "COACH");
    await tx.user_roles.create({ data: { user_id: user.id, role_id: role.id } });
    await tx.coach_profiles.create({ data: { user_id: user.id } }); // moderation_status = draft
    return user;
  });
  return mapUser(created);
}

/**
 * Частичное обновление профиля. Белый список полей: изменить можно только
 * перечисленные колонки, лишние ключи из запроса в БД не попадут.
 */
async function updateUserProfile(userId, fields) {
  const data = {};
  if (fields.firstName !== undefined) data.first_name = fields.firstName;
  if (fields.lastName !== undefined) data.last_name = fields.lastName;
  if (fields.email !== undefined) data.email = fields.email;
  if (fields.passwordHash !== undefined) data.password_hash = fields.passwordHash;
  if (fields.birthDate !== undefined) data.birth_date = toDbDate(fields.birthDate);
  if (fields.gender !== undefined) data.gender = fields.gender;

  if (Object.keys(data).length > 0) {
    data.updated_at = new Date();
    await prisma.users.updateMany({ where: { id: toId(userId) }, data });
  }
  return getUserById(userId);
}

module.exports = {
  getUserById,
  getUserByEmail,
  getUserByGoogleSub,
  linkGoogleSub,
  getUserRoles,
  getAccess,
  deleteOtherSessions,
  listActiveUserIdsByRole,
  createUserWithClientRole,
  createUserWithRole,
  createCoachWithDraftCard,
  updateUserProfile,
};
