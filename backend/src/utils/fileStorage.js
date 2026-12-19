const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");

/**
 * Загруженные файлы. Рабочая копия всегда лежит в backend/uploads/<папка>.
 * Если заданы S3_*, файл дублируется в S3-хранилище, а папка uploads становится кэшем:
 * на хостинге без постоянного диска (Render) недостающий файл скачивается оттуда при обращении.
 */
const UPLOADS_ROOT = path.join(__dirname, "..", "..", "uploads");

const { S3_BUCKET, S3_ENDPOINT, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
const isRemote = Boolean(S3_BUCKET && S3_ENDPOINT && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY);

const client = isRemote
  ? new S3Client({
      endpoint: S3_ENDPOINT,
      region: S3_REGION || "auto",
      credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY },
      forcePathStyle: true,
      // Новые контрольные суммы AWS понимают не все совместимые хранилища.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    })
  : null;

const localPath = (folder, name) => path.join(UPLOADS_ROOT, folder, path.basename(name));
const objectKey = (folder, name) => `${folder}/${path.basename(name)}`;

async function saveRemote(folder, name) {
  if (!client) return;
  const file = localPath(folder, name);
  const { size } = await fs.promises.stat(file);
  await client.send(
    new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: objectKey(folder, name),
      Body: fs.createReadStream(file),
      ContentLength: size,
    })
  );
}

async function removeFile(folder, name) {
  await fs.promises.unlink(localPath(folder, name)).catch(() => {});
  if (!client) return;
  await client
    .send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: objectKey(folder, name) }))
    .catch((error) => console.error("[storage] не удалось удалить файл", objectKey(folder, name), error.message));
}

/** Одновременные запросы одного файла ждут общую загрузку. */
const downloads = new Map();

async function download(folder, name) {
  const target = localPath(folder, name);
  const temp = `${target}.${process.pid}.part`;
  await fs.promises.mkdir(path.dirname(target), { recursive: true });
  try {
    const { Body } = await client.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: objectKey(folder, name) }));
    await pipeline(Body, fs.createWriteStream(temp));
    await fs.promises.rename(temp, target);
  } catch (error) {
    await fs.promises.unlink(temp).catch(() => {});
    throw error;
  }
}

/** Гарантирует локальную копию. Если файла нет нигде, просто выходит: 404 вернёт раздача файлов. */
async function ensureLocal(folder, name) {
  if (!client) return;
  const key = objectKey(folder, name);
  const exists = await fs.promises.access(localPath(folder, name)).then(() => true, () => false);
  if (exists) return;
  if (!downloads.has(key)) {
    downloads.set(key, download(folder, name).finally(() => downloads.delete(key)));
  }
  try {
    await downloads.get(key);
  } catch (error) {
    if (error.name !== "NoSuchKey" && error.$metadata?.httpStatusCode !== 404) throw error;
  }
}

const uploadedFiles = (req) => (req.file ? [req.file] : Object.values(req.files || {}).flat());

/** После multer: отправляет принятые файлы в хранилище. */
function persistUploads(folder) {
  return async (req, _res, next) => {
    const files = uploadedFiles(req);
    try {
      for (const file of files) await saveRemote(folder, file.filename);
      next();
    } catch (error) {
      console.error("[storage] не удалось сохранить файл", error);
      await Promise.all(files.map((file) => removeFile(folder, file.filename)));
      next(Object.assign(new Error("Не удалось сохранить файл. Попробуйте ещё раз"), { statusCode: 503 }));
    }
  };
}

/** Перед express.static: подтягивает файл из хранилища, если его нет на диске. */
function restoreUpload(folder) {
  return async (req, _res, next) => {
    try {
      const name = decodeURIComponent(req.path.slice(1));
      if (/^[\w-]+\.\w+$/.test(name)) await ensureLocal(folder, name);
      next();
    } catch (error) {
      next(error);
    }
  };
}

module.exports = { UPLOADS_ROOT, uploadedFiles, isRemote, saveRemote, removeFile, ensureLocal, persistUploads, restoreUpload };
