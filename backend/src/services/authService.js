const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const authRepository = require("../repositories/authRepository");
const notificationsService = require("./notificationsService");
const env = require("../config/env");
const {
  normalizeDbDate,
  assertReasonableBirthDateForPatch,
} = require("../utils/birthDateAge");
const httpError = require("../utils/httpError");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateEmail(email) {
  return EMAIL_REGEX.test(String(email || "").trim().toLowerCase());
}

function mapUserPublic(user, roles) {
  return {
    id: user.id,
    email: user.email,
    firstName: user.first_name,
    lastName: user.last_name,
    birthDate: normalizeDbDate(user.birth_date),
    gender: user.gender || null,
    hasGoogle: Boolean(user.google_sub),
    isActive: user.is_active,
    createdAt: user.created_at,
    roles,
  };
}

const ACCOUNT_TYPES = ["client", "coach"];

async function register(data) {
  const accountType = String(data.accountType || "client").trim().toLowerCase();
  if (!ACCOUNT_TYPES.includes(accountType)) {
    throw httpError(400, "Тип аккаунта: client или coach");
  }

  if (!validateEmail(data.email)) {
    throw httpError(400, "Проверьте адрес электронной почты");
  }

  if (!data.password || data.password.length < 6) {
    throw httpError(400, "Пароль должен быть не короче 6 символов");
  }

  if (!data.firstName || !data.lastName) {
    throw httpError(400, "Укажите имя и фамилию");
  }

  const normalizedEmail = data.email.trim().toLowerCase();
  const existingUser = await authRepository.getUserByEmail(normalizedEmail);
  if (existingUser) {
    throw httpError(409, "Эта почта уже зарегистрирована. Войдите в аккаунт");
  }

  if (accountType === "coach") {
    return registerCoach(data, normalizedEmail);
  }

  // Тренера клиент выбирает в каталоге после регистрации (заявка → оплата → сотрудничество).
  // Раньше coachId из формы регистрации назначал тренера сразу — в обход модерации карточки
  // и оплаты размещения. Поле больше не принимается.
  const passwordHash = await bcrypt.hash(data.password, 10);
  const createdUser = await authRepository.createUserWithClientRole({
    email: normalizedEmail,
    passwordHash,
    firstName: data.firstName,
    lastName: data.lastName,
    birthDate: null,
    gender: null,
  });

  const roles = await authRepository.getUserRoles(createdUser.id);
  await notificationsService.notifyAdminsNewClientRegistered(Number(createdUser.id));

  return mapUserPublic(createdUser, roles);
}

/** Тренер регистрируется сам; в каталог попадёт после модерации карточки и оплаты размещения. */
async function registerCoach(data, normalizedEmail) {
  const passwordHash = await bcrypt.hash(data.password, 10);
  const createdUser = await authRepository.createCoachWithDraftCard({
    email: normalizedEmail,
    passwordHash,
    firstName: String(data.firstName).trim(),
    lastName: String(data.lastName).trim(),
  });
  const roles = await authRepository.getUserRoles(createdUser.id);
  return mapUserPublic(createdUser, roles);
}

async function login(data) {
  if (!validateEmail(data.email) || !data.password || typeof data.password !== "string") {
    throw httpError(400, "Введите почту и пароль");
  }

  const normalizedEmail = data.email.trim().toLowerCase();
  const user = await authRepository.getUserByEmail(normalizedEmail);
  if (!user) {
    throw httpError(401, "Неверная почта или пароль");
  }

  const passwordMatches = await bcrypt.compare(data.password, user.password_hash);
  if (!passwordMatches) {
    throw httpError(401, "Неверная почта или пароль");
  }
  if (!user.is_active) {
    throw httpError(403, "Учётная запись отключена");
  }

  const roles = await authRepository.getUserRoles(user.id);
  return mapUserPublic(user, roles);
}

async function getMeByUserId(userId) {
  const user = await authRepository.getUserById(userId);
  if (!user) {
    throw httpError(404, "Пользователь не найден");
  }

  const roles = await authRepository.getUserRoles(user.id);
  return mapUserPublic(user, roles);
}

const GOOGLE_CONFIRM_MS = 10 * 60 * 1000;

/**
 * Почту и пароль меняет только тот, кто знает текущий пароль. У созданных через Google аккаунтов
 * пароля нет, поэтому вместо него подходит недавний вход через Google.
 */
async function confirmIdentity(user, currentPassword, googleLoginAt) {
  if (googleLoginAt && Date.now() - googleLoginAt < GOOGLE_CONFIRM_MS) return;
  if (!currentPassword) {
    throw httpError(
      400,
      user.google_sub
        ? "Введите текущий пароль. Если его нет, войдите через Google заново и повторите в течение 10 минут"
        : "Введите текущий пароль"
    );
  }
  if (!(await bcrypt.compare(String(currentPassword), user.password_hash))) {
    throw httpError(400, "Текущий пароль неверный");
  }
}

async function patchMeProfile(userId, roles, body, { sid, googleLoginAt } = {}) {
  const user = await authRepository.getUserById(userId);
  if (!user) {
    throw httpError(404, "Пользователь не найден");
  }

  const updates = {};

  if (body.firstName !== undefined) {
    const firstName = String(body.firstName || "").trim();
    if (!firstName) {
      throw httpError(400, "Имя не может быть пустым");
    }
    updates.firstName = firstName;
  }

  if (body.lastName !== undefined) {
    const lastName = String(body.lastName || "").trim();
    if (!lastName) {
      throw httpError(400, "Фамилия не может быть пустой");
    }
    updates.lastName = lastName;
  }

  if (body.email !== undefined) {
    const email = String(body.email || "").trim().toLowerCase();
    if (!validateEmail(email)) {
      throw httpError(400, "Проверьте адрес электронной почты");
    }
    if (email !== user.email) {
      const existing = await authRepository.getUserByEmail(email);
      if (existing && Number(existing.id) !== Number(userId)) {
        throw httpError(409, "Пользователь с таким email уже есть");
      }
      updates.email = email;
    }
  }

  let passwordHash;
  const newPassword =
    body.newPassword != null && String(body.newPassword).trim() !== ""
      ? String(body.newPassword)
      : "";
  if (newPassword) {
    if (newPassword.length < 6) {
      throw httpError(400, "Новый пароль должен быть не короче 6 символов");
    }
    passwordHash = await bcrypt.hash(newPassword, 10);
  }
  if (passwordHash || updates.email) await confirmIdentity(user, body.currentPassword, googleLoginAt);

  const profileUpdates = {};
  if (updates.firstName !== undefined) profileUpdates.firstName = updates.firstName;
  if (updates.lastName !== undefined) profileUpdates.lastName = updates.lastName;
  if (updates.email !== undefined) profileUpdates.email = updates.email;
  if (passwordHash !== undefined) profileUpdates.passwordHash = passwordHash;

  if (body.birthDate !== undefined && roles.includes("CLIENT")) {
    const raw = String(body.birthDate || "").trim().slice(0, 10);
    if (raw !== "") {
      assertReasonableBirthDateForPatch(raw);
      profileUpdates.birthDate = raw;
    }
  }

  if (body.birthDate !== undefined && !roles.includes("CLIENT")) {
    const raw = String(body.birthDate || "").trim().slice(0, 10);
    if (raw !== "") {
      throw httpError(403, "Дату рождения может менять только клиент");
    }
  }

  if (Object.keys(profileUpdates).length > 0) {
    await authRepository.updateUserProfile(userId, profileUpdates);
  }

  if (passwordHash) await authRepository.deleteOtherSessions(userId, sid);

  if (Object.keys(profileUpdates).length === 0) {
    throw httpError(400, "Нет данных для сохранения");
  }

  return getMeByUserId(userId);
}

function publicAppBaseUrl() {
  const fromEnv = (env.publicAppUrl || "").replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  const firstOrigin = String(env.frontendOrigin || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)[0];
  if (firstOrigin) return firstOrigin.replace(/\/$/, "");
  return "https://localhost";
}

function googleOAuthRedirectUri() {
  return `${publicAppBaseUrl()}/api/auth/oauth/google/callback`;
}

function isGoogleOAuthConfigured() {
  return Boolean(env.googleOAuth.clientId && env.googleOAuth.clientSecret);
}

function buildGoogleAuthUrl(state) {
  if (!isGoogleOAuthConfigured()) {
    throw httpError(503, "Вход через Google сейчас недоступен");
  }
  const params = new URLSearchParams({
    client_id: env.googleOAuth.clientId,
    redirect_uri: googleOAuthRedirectUri(),
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    include_granted_scopes: "true",
    state,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

async function exchangeGoogleCode(code) {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.googleOAuth.clientId,
      client_secret: env.googleOAuth.clientSecret,
      redirect_uri: googleOAuthRedirectUri(),
      grant_type: "authorization_code",
    }),
  });
  const tokenJson = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw httpError(
      400,
      tokenJson.error_description || tokenJson.error || "Не удалось обменять код Google OAuth"
    );
  }

  const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });
  const profile = await profileRes.json().catch(() => ({}));
  if (!profileRes.ok || !profile.sub) {
    throw httpError(400, "Не удалось получить профиль Google");
  }
  return profile;
}

async function loginOrRegisterWithGoogleProfile(profile) {
  const googleSub = String(profile.sub);
  const email = String(profile.email || "")
    .trim()
    .toLowerCase();
  if (!email || !validateEmail(email)) {
    throw httpError(400, "У аккаунта Google нет подтверждённого email");
  }

  let user = await authRepository.getUserByGoogleSub(googleSub);
  let created = false;

  if (!user) {
    const byEmail = await authRepository.getUserByEmail(email);
    if (byEmail) {
      if (byEmail.google_sub && byEmail.google_sub !== googleSub) {
        throw httpError(409, "Этот email уже связан с другим Google-аккаунтом");
      }
      user = await authRepository.linkGoogleSub(byEmail.id, googleSub);
    } else {
      const firstName =
        String(profile.given_name || "").trim() ||
        String(profile.name || "").trim().split(/\s+/)[0] ||
        "Google";
      const lastName =
        String(profile.family_name || "").trim() ||
        String(profile.name || "").trim().split(/\s+/).slice(1).join(" ") ||
        "User";
      const randomPassword = crypto.randomBytes(32).toString("hex");
      const passwordHash = await bcrypt.hash(randomPassword, 10);
      user = await authRepository.createUserWithClientRole({
        email,
        passwordHash,
        firstName,
        lastName,
        birthDate: null,
        googleSub,
      });
      created = true;
      await notificationsService.notifyAdminsNewClientRegistered(Number(user.id));
    }
  }

  if (!user?.is_active) {
    throw httpError(403, "Учётная запись отключена");
  }

  const roles = await authRepository.getUserRoles(user.id);
  return { user: mapUserPublic(user, roles), created };
}

async function ensureAdminUser() {
  const adminEmail = env.admin.email.trim().toLowerCase();
  let adminUser = await authRepository.getUserByEmail(adminEmail);
  if (!adminUser) {
    if (!env.admin.password) {
      console.warn("Администратор не создан: задайте ADMIN_PASSWORD");
      return { created: false, email: adminEmail };
    }
    const passwordHash = await bcrypt.hash(env.admin.password, 10);
    adminUser = await authRepository.createUserWithRole(
      {
        email: adminEmail,
        passwordHash,
        firstName: env.admin.firstName,
        lastName: env.admin.lastName,
      },
      "ADMIN"
    );
    return { created: true, email: adminUser.email };
  }

  const roles = await authRepository.getUserRoles(adminUser.id);
  if (!roles.includes("ADMIN")) {
    // Keep minimal behavior: do not mutate existing user roles silently.
    return { created: false, email: adminUser.email };
  }

  return { created: false, email: adminUser.email };
}

module.exports = {
  register,
  login,
  getMeByUserId,
  patchMeProfile,
  ensureAdminUser,
  isGoogleOAuthConfigured,
  buildGoogleAuthUrl,
  exchangeGoogleCode,
  loginOrRegisterWithGoogleProfile,
  publicAppBaseUrl,
};
