const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const uploadsDir = path.join(__dirname, "..", "..", "uploads", "certificates");

/** Разрешённые типы: изображения и PDF. Расширение берётся из MIME, а не из имени файла. */
const ALLOWED = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(uploadsDir, { recursive: true });
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ALLOWED[file.mimetype] || ""}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname !== "file") return cb(null, false);
    if (ALLOWED[file.mimetype]) return cb(null, true);
    return cb(new Error("Допустимые форматы сертификата: JPEG, PNG, WebP, PDF"));
  },
});

module.exports = {
  uploadCoachCertificate: upload.single("file"),
  uploadsDir,
};
