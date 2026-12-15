const fs = require("fs");
const path = require("path");
const multer = require("multer");

const uploadsDir = path.join(__dirname, "..", "..", "uploads", "exercises");

function ensureUploadsDir() {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureUploadsDir();
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = /^\.[a-z0-9]+$/i.test(ext) ? ext : "";
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${safeExt}`);
  },
});

function exerciseMediaFileFilter(_req, file, cb) {
  if (file.fieldname === "image") {
    if (/^image\/(jpeg|png|gif|webp)$/i.test(file.mimetype)) {
      return cb(null, true);
    }
    return cb(new Error("Допустимые форматы фото: JPEG, PNG, GIF, WebP"));
  }
  if (file.fieldname === "video") {
    if (/^video\/(mp4|webm|quicktime)$/i.test(file.mimetype)) {
      return cb(null, true);
    }
    return cb(new Error("Допустимые форматы видео: MP4, WebM, MOV"));
  }
  return cb(null, false);
}

const upload = multer({
  storage,
  limits: { fileSize: 80 * 1024 * 1024 },
  fileFilter: exerciseMediaFileFilter,
});

const uploadExerciseMedia = upload.fields([
  { name: "image", maxCount: 1 },
  { name: "video", maxCount: 1 },
]);

module.exports = {
  uploadExerciseMedia,
  uploadsDir,
};
