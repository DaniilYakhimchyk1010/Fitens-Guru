const dotenv = require("dotenv");

dotenv.config();

// Render сам сообщает публичный адрес сервиса.
const hostUrl = process.env.RENDER_EXTERNAL_URL || "";

const env = {
  port: Number(process.env.PORT || 4000),
  /** Публичный базовый URL API (для ссылок на загруженные файлы). Например https://api.example.com */
  publicApiBaseUrl: (process.env.PUBLIC_API_BASE_URL || hostUrl).replace(/\/$/, ""),
  /** Публичный URL SPA. */
  publicAppUrl: (process.env.PUBLIC_APP_URL || hostUrl).replace(/\/$/, ""),
  frontendOrigin: process.env.FRONTEND_ORIGIN || hostUrl || "http://localhost:5173",
  sessionSecret: process.env.SESSION_SECRET || "dev_session_secret_change_me",
  nodeEnv: process.env.NODE_ENV || "development",
  googleOAuth: {
    clientId: process.env.GOOGLE_OAUTH_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET || "",
  },
  /** Ключ шифрования refresh-токенов Google Календаря: openssl rand -base64 32 */
  googleTokenKey: process.env.GOOGLE_TOKEN_ENCRYPTION_KEY || "",
  /** Ключи push-уведомлений: npx web-push generate-vapid-keys */
  push: {
    publicKey: process.env.VAPID_PUBLIC_KEY || "",
    privateKey: process.env.VAPID_PRIVATE_KEY || "",
    subject: "",
  },
  admin: {
    email: process.env.ADMIN_EMAIL || "admin@fitness.local",
    password: process.env.ADMIN_PASSWORD || "",
    firstName: process.env.ADMIN_FIRST_NAME || "System",
    lastName: process.env.ADMIN_LAST_NAME || "Admin",
  },
  db: {
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || "fitness_db",
    user: process.env.DB_USER || "fitness_user",
    password: process.env.DB_PASSWORD || "fitness_pass",
  },
};

// Контакт для сервисов пушей: mailto: или https-адрес сайта.
env.push.subject =
  process.env.VAPID_SUBJECT || (env.publicAppUrl.startsWith("https:") ? env.publicAppUrl : "https://localhost");

/** Строка подключения для Prisma: DATABASE_URL или сборка из DB_* (пароль экранируется). */
env.databaseUrl =
  process.env.DATABASE_URL ||
  `postgresql://${encodeURIComponent(env.db.user)}:${encodeURIComponent(env.db.password)}` +
    `@${env.db.host}:${env.db.port}/${encodeURIComponent(env.db.database)}`;

// Neon по умолчанию выдаёт адрес через пул (-pooler), а миграциям Prisma нужно прямое подключение.
env.databaseUrl = env.databaseUrl.replace(/-pooler(\.[^/@]*neon\.tech)/, "$1");

// На публичном хостинге запасные значения из кода недопустимы: они известны всем, кто видел репозиторий.
if (process.env.RENDER) {
  const missing = ["DATABASE_URL", "SESSION_SECRET", "ADMIN_EMAIL", "ADMIN_PASSWORD"].filter(
    (name) => !process.env[name]
  );
  if (missing.length) throw new Error(`Не заданы переменные окружения: ${missing.join(", ")}`);
}

module.exports = env;
