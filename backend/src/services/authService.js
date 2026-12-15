const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const authRepository = require("../repositories/authRepository");
const notificationsService = require("./notificationsService");
const env = require("../config/env");
const {
  normalizeDbDate,
  assertReasonableBirthDateForPatch,
} = require("../utils/birthDateAge");
const { validateTelegramInitData } = require("../utils/telegramWebApp");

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
    isActive: user.is_active,
    createdAt: user.created_at,
    telegramId: user.telegram_id != null ? Number(user.telegram_id) : null,
    roles,
  };
}

function isTelegramAuthConfigured() {
  return Boolean(String(env.telegramBotToken || "").trim());
}

const ACCOUNT_TYPES = ["client", "coach"];

async function register(data) {
  const accountType = String(data.accountType || "client").trim().toLowerCase();
  if (!ACCOUNT_TYPES.includes(accountType)) {
    const error = new Error("Тип аккаунта: client или coach");
    error.statusCode = 400;
    throw error;
  }

  if (!validateEmail(data.email)) {
    const error = new Error("Valid email is required");
    error.statusCode = 400;
    throw error;
  }

  if (!data.password || data.password.length < 6) {
    const error = new Error("Password must be at least 6 characters");
    error.statusCode = 400;
    throw error;
  }

  if (!data.firstName || !data.lastName) {
    const error = new Error("firstName and lastName are required");
    error.statusCode = 400;
    throw error;
  }

  const normalizedEmail = data.email.trim().toLowerCase();
  const existingUser = await authRepository.getUserByEmail(normalizedEmail);
  if (existingUser) {
    const error = new Error("User with this email already exists");
    error.statusCode = 409;
    throw error;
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
  if (!validateEmail(data.email) || !data.password) {
    const error = new Error("email and password are required");
    error.statusCode = 400;
    throw error;
  }

  const normalizedEmail = data.email.trim().toLowerCase();
  const user = await authRepository.getUserByEmail(normalizedEmail);
  if (!user) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  const passwordMatches = await bcrypt.compare(data.password, user.password_hash);
  if (!passwordMatches) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  const roles = await authRepository.getUserRoles(user.id);
  return mapUserPublic(user, roles);
}

async function getMeByUserId(userId) {
  const user = await authRepository.getUserById(userId);
  if (!user) {
    const error = new Error("User not found");
    error.statusCode = 404;
    throw error;
  }

  const roles = await authRepository.getUserRoles(user.id);
  return mapUserPublic(user, roles);
}

async function patchMeProfile(userId, roles, body) {
  const user = await authRepository.getUserById(userId);
  if (!user) {
    const error = new Error("User not found");
    error.statusCode = 404;
    throw error;
  }

  const updates = {};

  if (body.firstName !== undefined) {
    const firstName = String(body.firstName || "").trim();
    if (!firstName) {
      const error = new Error("Имя не может быть пустым");
      error.statusCode = 400;
      throw error;
    }
    updates.firstName = firstName;
  }

  if (body.lastName !== undefined) {
    const lastName = String(body.lastName || "").trim();
    if (!lastName) {
      const error = new Error("Фамилия не может быть пустой");
      error.statusCode = 400;
      throw error;
    }
    updates.lastName = lastName;
  }

  if (body.email !== undefined) {
    const email = String(body.email || "").trim().toLowerCase();
    if (!validateEmail(email)) {
      const error = new Error("Некорректный email");
      error.statusCode = 400;
      throw error;
    }
    if (email !== user.email) {
      const existing = await authRepository.getUserByEmail(email);
      if (existing && Number(existing.id) !== Number(userId)) {
        const error = new Error("Пользователь с таким email уже есть");
        error.statusCode = 409;
        throw error;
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
      const error = new Error("Новый пароль должен быть не короче 6 символов");
      error.statusCode = 400;
      throw error;
    }
    passwordHash = await bcrypt.hash(newPassword, 10);
  }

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
      const error = new Error("Дату рождения может менять только клиент");
      error.statusCode = 403;
      throw error;
    }
  }

  if (Object.keys(profileUpdates).length > 0) {
    await authRepository.updateUserProfile(userId, profileUpdates);
  }

  if (Object.keys(profileUpdates).length === 0) {
    const error = new Error("Нет данных для сохранения");
    error.statusCode = 400;
    throw error;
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
    const error = new Error("Google OAuth не настроен (GOOGLE_OAUTH_CLIENT_ID / SECRET)");
    error.statusCode = 503;
    throw error;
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
    const error = new Error(
      tokenJson.error_description || tokenJson.error || "Не удалось обменять код Google OAuth"
    );
    error.statusCode = 400;
    throw error;
  }

  const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });
  const profile = await profileRes.json().catch(() => ({}));
  if (!profileRes.ok || !profile.sub) {
    const error = new Error("Не удалось получить профиль Google");
    error.statusCode = 400;
    throw error;
  }
  return profile;
}

async function loginOrRegisterWithGoogleProfile(profile) {
  const googleSub = String(profile.sub);
  const email = String(profile.email || "")
    .trim()
    .toLowerCase();
  if (!email || !validateEmail(email)) {
    const error = new Error("У аккаунта Google нет подтверждённого email");
    error.statusCode = 400;
    throw error;
  }

  let user = await authRepository.getUserByGoogleSub(googleSub);
  let created = false;

  if (!user) {
    const byEmail = await authRepository.getUserByEmail(email);
    if (byEmail) {
      if (byEmail.google_sub && byEmail.google_sub !== googleSub) {
        const error = new Error("Этот email уже связан с другим Google-аккаунтом");
        error.statusCode = 409;
        throw error;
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
    const error = new Error("Учётная запись отключена");
    error.statusCode = 403;
    throw error;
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

async function loginOrRegisterWithTelegram(initData) {
  if (!isTelegramAuthConfigured()) {
    const error = new Error("Telegram Mini App не настроен (нет TELEGRAM_BOT_TOKEN)");
    error.statusCode = 503;
    throw error;
  }

  const parsed = validateTelegramInitData(initData, env.telegramBotToken);
  const tg = parsed.user;
  const telegramId = Number(tg.id);
  if (!Number.isFinite(telegramId) || telegramId <= 0) {
    const error = new Error("Некорректный Telegram user id");
    error.statusCode = 400;
    throw error;
  }

  let user = await authRepository.getUserByTelegramId(telegramId);
  let created = false;

  if (!user) {
    const firstName = tg.firstName || tg.username || "Telegram";
    const lastName = tg.lastName || "User";
    const email = `tg_${telegramId}@telegram.local`;
    const randomPassword = crypto.randomBytes(32).toString("hex");
    const passwordHash = await bcrypt.hash(randomPassword, 10);
    user = await authRepository.createUserWithClientRole({
      email,
      passwordHash,
      firstName,
      lastName,
      birthDate: null,
      gender: null,
      telegramId,
    });
    created = true;
    await notificationsService.notifyAdminsNewClientRegistered(Number(user.id));
  }

  if (!user?.is_active) {
    const error = new Error("Учётная запись отключена");
    error.statusCode = 403;
    throw error;
  }

  const roles = await authRepository.getUserRoles(user.id);
  return { user: mapUserPublic(user, roles), created };
}

module.exports = {
  register,
  login,
  getMeByUserId,
  patchMeProfile,
  ensureAdminUser,
  isGoogleOAuthConfigured,
  isTelegramAuthConfigured,
  buildGoogleAuthUrl,
  exchangeGoogleCode,
  loginOrRegisterWithGoogleProfile,
  loginOrRegisterWithTelegram,
  publicAppBaseUrl,
};
