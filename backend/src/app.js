const path = require("path");
const express = require("express");
const multer = require("multer");
const cors = require("cors");
const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);

const env = require("./config/env");
const pool = require("./db/pool");
const healthRoutes = require("./routes/healthRoutes");
const authRoutes = require("./routes/authRoutes");
const usersRoutes = require("./routes/usersRoutes");
const coachClientsRoutes = require("./routes/coachClientsRoutes");
const rolesRoutes = require("./routes/rolesRoutes");
const programsRoutes = require("./routes/programsRoutes");
const metricsRoutes = require("./routes/metricsRoutes");
const workoutTodosRoutes = require("./routes/workoutTodosRoutes");
const notificationsRoutes = require("./routes/notificationsRoutes");
const exercisesRoutes = require("./routes/exercisesRoutes");
const coachListingRoutes = require("./routes/coachListingRoutes");
const mockCheckoutRoutes = require("./routes/mockCheckoutRoutes");
const nutritionRoutes = require("./routes/nutritionRoutes");
const marketplaceRoutes = require("./routes/marketplaceRoutes");
const coachChatRoutes = require("./routes/coachChatRoutes");
const coachNotesRoutes = require("./routes/coachNotesRoutes");
const googleCalendarRoutes = require("./routes/googleCalendarRoutes");
const coachProfilesRoutes = require("./routes/coachProfilesRoutes");
const clientProfilesRoutes = require("./routes/clientProfilesRoutes");
const adminCoachRoutes = require("./routes/adminCoachRoutes");
const adminClientRoutes = require("./routes/adminClientRoutes");
const coachCardRoutes = require("./routes/coachCardRoutes");
const coachModerationRoutes = require("./routes/coachModerationRoutes");
const coachDictionariesRoutes = require("./routes/coachDictionariesRoutes");
const moderationRoutes = require("./routes/moderationRoutes");
const userWorkoutsRoutes = require("./routes/userWorkoutsRoutes");
const { uploadsDir } = require("./middlewares/uploadExerciseMedia");
const { uploadsDir: coachUploadsDir } = require("./middlewares/uploadCoachPhoto");
const { uploadsDir: clientUploadsDir } = require("./middlewares/uploadClientPhoto");
const { uploadsDir: certificateUploadsDir } = require("./middlewares/uploadCoachCertificate");
const { restoreUpload } = require("./utils/fileStorage");
const { authenticate } = require("./middlewares/authMiddleware");
const errorHandler = require("./middlewares/errorHandler");

const app = express();

/** За reverse proxy (nginx): корректные req.protocol / Host для абсолютных URL (загрузки и т.д.). */
if (process.env.TRUST_PROXY === "1" || env.nodeEnv === "production") {
  app.set("trust proxy", 1);
}

const frontendOriginList = String(env.frontendOrigin || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

function isDevLocalhostOrigin(origin) {
  return /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
}

app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin) {
        return callback(null, true);
      }
      if (frontendOriginList.includes(origin)) {
        return callback(null, true);
      }
      if (env.nodeEnv !== "production" && isDevLocalhostOrigin(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  })
);

// Один сервис без nginx (Render): сервер сам отдаёт собранный сайт.
if (process.env.STATIC_DIR) {
  const staticDir = path.resolve(process.env.STATIC_DIR);
  app.use("/assets", express.static(path.join(staticDir, "assets"), { maxAge: "1y", immutable: true, fallthrough: false }));
  app.use(express.static(staticDir, { index: false }));
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path === "/api" || req.path.startsWith("/api/")) return next();
    return res.sendFile("index.html", { root: staticDir, headers: { "Cache-Control": "no-cache" }, cacheControl: false });
  });
}

app.use(express.json());
app.use(
  session({
    store: new PgSession({
      pool,
      tableName: "user_sessions",
      createTableIfMissing: true,
    }),
    secret: env.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: env.nodeEnv === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  })
);

app.get("/", (req, res) => {
  res.json({ message: "Fitness API is running" });
});

app.use(
  "/api/uploads/exercises",
  restoreUpload("exercises"),
  express.static(uploadsDir, {
    maxAge: env.nodeEnv === "production" ? "7d" : 0,
    fallthrough: false,
  })
);
app.use(
  "/api/uploads/coaches",
  restoreUpload("coaches"),
  express.static(coachUploadsDir, {
    maxAge: env.nodeEnv === "production" ? "7d" : 0,
    fallthrough: false,
  })
);
app.use(
  "/api/uploads/clients",
  restoreUpload("clients"),
  express.static(clientUploadsDir, {
    maxAge: env.nodeEnv === "production" ? "7d" : 0,
    fallthrough: false,
  })
);

app.use(
  "/api/uploads/certificates",
  restoreUpload("certificates"),
  express.static(certificateUploadsDir, {
    maxAge: env.nodeEnv === "production" ? "7d" : 0,
    fallthrough: false,
  })
);

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/coach-profiles", coachProfilesRoutes);
app.use("/api/client-profiles", clientProfilesRoutes);
app.use("/api/coach-dictionaries", coachDictionariesRoutes);
app.use("/api/coach/card", authenticate, coachCardRoutes);
app.use("/api/coach/listing", authenticate, coachListingRoutes);
app.use("/api/checkout/mock", authenticate, mockCheckoutRoutes);
// Агрегатор: каталог, сотрудничество, тарифы тренера, отзывы.
app.use("/api/catalog", marketplaceRoutes.catalog);
app.use("/api/engagements", marketplaceRoutes.engagements);
app.use("/api/admin/reviews", marketplaceRoutes.admin);
app.use("/api/admin/coach-moderation", authenticate, coachModerationRoutes);
app.use("/api/admin/moderation", authenticate, moderationRoutes);
app.use("/api/admin/coaches", authenticate, adminCoachRoutes);
app.use("/api/admin/clients", authenticate, adminClientRoutes);
app.use("/api/users", authenticate, usersRoutes);
app.use("/api/coach-clients", authenticate, coachClientsRoutes);
app.use("/api/roles", authenticate, rolesRoutes);
app.use("/api/programs", authenticate, programsRoutes);
app.use("/api/metrics", authenticate, metricsRoutes);
app.use("/api/workout-todos", authenticate, workoutTodosRoutes);
app.use("/api/user-workouts", authenticate, userWorkoutsRoutes);
app.use("/api/notifications", authenticate, notificationsRoutes);
app.use("/api/exercises", authenticate, exercisesRoutes);
app.use("/api/nutrition", authenticate, nutritionRoutes);
app.use("/api/coach-chat", authenticate, coachChatRoutes);
app.use("/api/coach-notes", authenticate, coachNotesRoutes);
app.use("/api/google-calendar", googleCalendarRoutes);
// После /api/coach/card и /api/coach/listing: тарифы, заявки и отзывы тренера.
app.use("/api/coach", marketplaceRoutes.coach);

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ message: "Файл слишком большой" });
    }
    return res.status(400).json({ message: err.message });
  }
  if (
    typeof err.message === "string" &&
    err.message.includes("Допустимые форматы")
  ) {
    return res.status(400).json({ message: err.message });
  }
  if (err.statusCode) {
    return res.status(err.statusCode).json({ message: err.message });
  }
  return errorHandler(err, req, res, next);
});

module.exports = app;
