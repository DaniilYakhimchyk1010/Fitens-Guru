const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const storage = require("../utils/fileStorage");
const httpError = require("../utils/httpError");

/**
 * Приём файлов. Имени файла и типу, которые прислал браузер, не доверяем:
 * расширение берём из белого списка, а содержимое сверяем по первым байтам.
 * Иначе вместо фото можно загрузить HTML-страницу, и сайт откроет её как свою.
 */
const MB = 1024 * 1024;
const HEAD_BYTES = 16;

const ascii = (b, from, to) => b.toString("latin1", from, to);
const isFtyp = (b) => ascii(b, 4, 8) === "ftyp";
const TYPES = {
  "image/jpeg": { kind: "photo", ext: ".jpg", check: (b) => b[0] === 0xff && b[1] === 0xd8 },
  "image/png": { kind: "photo", ext: ".png", check: (b) => ascii(b, 1, 4) === "PNG" },
  "image/gif": { kind: "photo", ext: ".gif", check: (b) => ascii(b, 0, 3) === "GIF" },
  "image/webp": { kind: "photo", ext: ".webp", check: (b) => ascii(b, 8, 12) === "WEBP" },
  "video/mp4": { kind: "video", ext: ".mp4", check: isFtyp },
  "video/quicktime": { kind: "video", ext: ".mov", check: (b) => isFtyp(b) || /^(moov|mdat|wide|free)$/.test(ascii(b, 4, 8)) },
  "video/webm": { kind: "video", ext: ".webm", check: (b) => b.readUInt32BE(0) === 0x1a45dfa3 },
  "application/pdf": { kind: "document", ext: ".pdf", check: (b) => ascii(b, 0, 5) === "%PDF-" },
};
const PHOTO = ["image/jpeg", "image/png", "image/gif", "image/webp"];
const VIDEO = ["video/mp4", "video/quicktime", "video/webm"];
const typeOf = (file) => TYPES[String(file.mimetype).toLowerCase()];

async function assertContent(file) {
  const head = Buffer.alloc(HEAD_BYTES);
  const fd = await fs.promises.open(file.path, "r");
  try {
    await fd.read(head, 0, HEAD_BYTES, 0);
  } finally {
    await fd.close();
  }
  if (!typeOf(file).check(head)) throw httpError(400, "Файл повреждён или не соответствует своему формату");
}

/**
 * @param {string} folder папка в uploads
 * @param {number} maxBytes предел размера одного файла
 * @param {Record<string, {types: string[], message: string}>} fields поле формы → допустимые типы.
 *   Одно поле — файл в req.file, несколько — в req.files.
 */
function createUpload({ folder, maxBytes, fields }) {
  const dir = path.join(storage.UPLOADS_ROOT, folder);
  const names = Object.keys(fields);
  const parser = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => fs.mkdir(dir, { recursive: true }, (err) => cb(err, dir)),
      filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(16).toString("hex")}${typeOf(file).ext}`),
    }),
    limits: { fileSize: maxBytes },
    fileFilter: (_req, file, cb) => {
      const { types, message } = fields[file.fieldname];
      return types.includes(String(file.mimetype).toLowerCase()) ? cb(null, true) : cb(httpError(400, message));
    },
  });
  const parse = names.length === 1 ? parser.single(names[0]) : parser.fields(names.map((name) => ({ name, maxCount: 1 })));

  return (req, res, next) => {
    parse(req, res, async (err) => {
      if (err) return next(err);
      const files = storage.uploadedFiles(req);
      try {
        for (const file of files) await assertContent(file);
        return next();
      } catch (error) {
        await Promise.all(files.map((file) => storage.removeFile(folder, file.filename)));
        return next(error);
      }
    });
  };
}

const photoField = { types: PHOTO, message: "Допустимые форматы фото: JPEG, PNG, GIF, WebP" };

const uploadClientPhoto = createUpload({ folder: "clients", maxBytes: 12 * MB, fields: { photo: photoField } });
const uploadCoachPhoto = createUpload({ folder: "coaches", maxBytes: 12 * MB, fields: { photo: photoField } });
const uploadCoachCertificate = createUpload({
  folder: "certificates",
  maxBytes: 10 * MB,
  fields: {
    file: {
      types: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
      message: "Допустимые форматы сертификата: JPEG, PNG, WebP, PDF",
    },
  },
});
const uploadExerciseMedia = createUpload({
  folder: "exercises",
  maxBytes: 80 * MB,
  fields: {
    image: photoField,
    video: { types: VIDEO, message: "Допустимые форматы видео: MP4, WebM, MOV" },
  },
});

// Чат. Запрос целиком ограничен nginx: client_max_body_size 80m.
const CHAT_PHOTO_MAX = 15 * MB;
const parseChatFile = createUpload({
  folder: "chat",
  maxBytes: 75 * MB,
  fields: {
    file: {
      types: [...PHOTO, ...VIDEO],
      message: "Можно отправить фото (JPEG, PNG, GIF, WebP) или видео (MP4, MOV, WebM)",
    },
  },
});

/** Кладёт в req.chatMedia { kind, file }. Файлы чата закрытые: отдаются через GET /api/coach-chat/media/:id. */
function uploadChatMedia(req, res, next) {
  parseChatFile(req, res, async (err) => {
    if (err) return next(err.code === "LIMIT_FILE_SIZE" ? httpError(400, "Видео слишком большое. Можно загрузить файл до 75 МБ") : err);
    if (!req.file) return next(httpError(400, "Выберите фото или видео"));
    const { kind } = typeOf(req.file);
    if (kind === "photo" && req.file.size > CHAT_PHOTO_MAX) {
      await storage.removeFile("chat", req.file.filename);
      return next(httpError(400, "Фото слишком большое. Можно загрузить файл до 15 МБ"));
    }
    req.chatMedia = { kind, file: req.file.filename };
    return next();
  });
}

module.exports = { uploadClientPhoto, uploadCoachPhoto, uploadCoachCertificate, uploadExerciseMedia, uploadChatMedia };
