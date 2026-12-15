const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const storage = require("../utils/fileStorage");

/** Файлы чата закрытые: отдаются только участникам через GET /api/coach-chat/media/:id. */
const uploadsDir = path.join(__dirname, "..", "..", "uploads", "chat");

const MB = 1024 * 1024;
// Запрос целиком ограничен nginx: client_max_body_size 80m.
const MAX_BYTES = { photo: 15 * MB, video: 75 * MB };

const isFtyp = (b) => b.toString("latin1", 4, 8) === "ftyp";
const TYPES = {
  "image/jpeg": { kind: "photo", ext: ".jpg", check: (b) => b[0] === 0xff && b[1] === 0xd8 },
  "image/png": { kind: "photo", ext: ".png", check: (b) => b.toString("latin1", 1, 4) === "PNG" },
  "image/gif": { kind: "photo", ext: ".gif", check: (b) => b.toString("latin1", 0, 3) === "GIF" },
  "image/webp": { kind: "photo", ext: ".webp", check: (b) => b.toString("latin1", 8, 12) === "WEBP" },
  "video/mp4": { kind: "video", ext: ".mp4", check: isFtyp },
  "video/quicktime": { kind: "video", ext: ".mov", check: (b) => isFtyp(b) || /^(moov|mdat|wide|free)$/.test(b.toString("latin1", 4, 8)) },
  "video/webm": { kind: "video", ext: ".webm", check: (b) => b.readUInt32BE(0) === 0x1a45dfa3 },
};

function httpError(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => fs.mkdir(uploadsDir, { recursive: true }, (err) => cb(err, uploadsDir)),
    filename: (_req, file, cb) => cb(null, `${crypto.randomBytes(16).toString("hex")}${TYPES[file.mimetype].ext}`),
  }),
  limits: { fileSize: MAX_BYTES.video, files: 1 },
  fileFilter: (_req, file, cb) =>
    TYPES[file.mimetype]
      ? cb(null, true)
      : cb(httpError("Можно отправить фото (JPEG, PNG, GIF, WebP) или видео (MP4, MOV, WebM)")),
}).single("file");

const removeFile = (name) => storage.removeFile("chat", name);

async function inspect(file) {
  const type = TYPES[file.mimetype];
  if (file.size > MAX_BYTES[type.kind]) throw httpError("Фото — до 15 МБ");
  const head = Buffer.alloc(16);
  const handle = await fs.promises.open(file.path, "r");
  try {
    await handle.read(head, 0, 16, 0);
  } finally {
    await handle.close();
  }
  if (!type.check(head)) throw httpError("Файл повреждён или это не фото и не видео");
  return type.kind;
}

/** Кладёт в req.chatMedia { kind, file }. Неподходящий файл удаляет. */
function uploadChatMedia(req, res, next) {
  upload(req, res, async (err) => {
    if (err) return next(err.code === "LIMIT_FILE_SIZE" ? httpError("Видео — до 75 МБ") : err);
    if (!req.file) return next(httpError("Выберите фото или видео"));
    try {
      req.chatMedia = { kind: await inspect(req.file), file: req.file.filename };
      return next();
    } catch (error) {
      await removeFile(req.file.filename);
      return next(error);
    }
  });
}

module.exports = { uploadChatMedia, removeFile, uploadsDir };
