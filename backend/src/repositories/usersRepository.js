const { prisma, toId, toDbDate, toPgRow } = require("../db/prisma");

const ROLE_CODES_SELECT = { user_roles: { select: { role: { select: { code: true } } } } };

/** Пользователь + массив кодов ролей (раньше: ARRAY_AGG(r.code)). */
function withRoles(user, extra = {}) {
  const { user_roles: links, coach_profile, client_profile, ...rest } = user;
  return {
    ...toPgRow(rest, ["birth_date"]),
    roles: links.map((link) => link.role.code),
    ...extra,
  };
}

async function getAllUsers() {
  const users = await prisma.users.findMany({
    orderBy: { id: "desc" },
    select: {
      id: true,
      email: true,
      first_name: true,
      last_name: true,
      birth_date: true,
      is_active: true,
      created_at: true,
      ...ROLE_CODES_SELECT,
      coach_profile: { select: { photo_url: true } },
      client_profile: { select: { photo_url: true } },
    },
  });
  return users.map((u) =>
    withRoles(u, {
      // COALESCE(cp_coach.photo_url, cp_client.photo_url)
      photo_url: u.coach_profile?.photo_url ?? u.client_profile?.photo_url ?? null,
    })
  );
}

async function createUser(payload) {
  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.users.create({
      data: {
        email: payload.email,
        password_hash: payload.passwordHash,
        first_name: payload.firstName,
        last_name: payload.lastName,
        birth_date: toDbDate(payload.birthDate ?? null),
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

    const role = await tx.roles.findUnique({ where: { code: "CLIENT" }, select: { id: true } });
    if (role) {
      await tx.user_roles.create({ data: { user_id: user.id, role_id: role.id } });
    }
    return user;
  });
  return toPgRow(created, ["birth_date"]);
}

async function setRoleForUser(userId, roleCode) {
  const id = toId(userId);
  return prisma.$transaction(async (tx) => {
    const user = await tx.users.findUnique({ where: { id }, select: { id: true } });
    if (!user) {
      const error = new Error("User not found");
      error.statusCode = 404;
      throw error;
    }

    const role = await tx.roles.findUnique({ where: { code: roleCode }, select: { id: true } });
    if (!role) {
      const error = new Error("Role not found");
      error.statusCode = 404;
      throw error;
    }

    await tx.user_roles.deleteMany({ where: { user_id: id } });
    await tx.user_roles.create({ data: { user_id: id, role_id: role.id } });

    const updated = await tx.users.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        first_name: true,
        last_name: true,
        is_active: true,
        created_at: true,
        ...ROLE_CODES_SELECT,
      },
    });
    return withRoles(updated);
  });
}

async function deleteUserById(userId) {
  const { count } = await prisma.users.deleteMany({ where: { id: toId(userId) } });
  return count > 0;
}

async function findUserByEmailWithRoles(normalizedEmail) {
  // LOWER(TRIM(email)) в Prisma-фильтрах не выразить — точечный raw-запрос.
  // Tagged template $queryRaw передаёт значение параметром ($1), а не склейкой строки.
  const found = await prisma.$queryRaw`
    SELECT id FROM users WHERE LOWER(TRIM(email)) = ${normalizedEmail} LIMIT 1
  `;
  if (!found[0]) return null;

  const user = await prisma.users.findUnique({
    where: { id: found[0].id },
    select: {
      id: true,
      email: true,
      first_name: true,
      last_name: true,
      is_active: true,
      created_at: true,
      ...ROLE_CODES_SELECT,
    },
  });
  return user ? withRoles(user) : null;
}

module.exports = {
  getAllUsers,
  createUser,
  setRoleForUser,
  deleteUserById,
  findUserByEmailWithRoles,
};
