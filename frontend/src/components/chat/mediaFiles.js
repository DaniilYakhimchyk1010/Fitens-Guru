/** Подготовка фото и видео к отправке в чат. Ограничения повторяют сервер (middlewares/uploads.js). */

const MB = 1024 * 1024;
const PHOTO_MAX = 15 * MB;
const VIDEO_MAX = 75 * MB;
const PHOTO_SIDE = 2048;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];

export const FILES_MAX = 10;

async function preparePhoto(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`Не удалось открыть фото «${file.name}»`);
  }
  const { width, height } = bitmap;
  const scale = Math.min(1, PHOTO_SIDE / Math.max(width, height));
  // GIF оставляем как есть, чтобы не потерять анимацию. Остальные сжимаем: заодно из файла уходит геометка.
  if (file.type === "image/gif") {
    bitmap.close();
    if (file.size > PHOTO_MAX) throw new Error("GIF слишком большой. Можно загрузить файл до 15 МБ");
    return { blob: file, width, height };
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error(`Не удалось открыть фото «${file.name}»`);
  return { blob, width: canvas.width, height: canvas.height };
}

/** Размер кадра. Если браузер не знает формат, отправляем без размера. */
function readVideoSize(url) {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const done = (size) => {
      clearTimeout(timer);
      video.removeAttribute("src");
      resolve(size);
    };
    const timer = setTimeout(() => done({}), 5000);
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => done(video.videoWidth ? { width: video.videoWidth, height: video.videoHeight } : {});
    video.onerror = () => done({});
    video.src = url;
  });
}

let nextKey = 1;

/** Файл → { key, kind, blob, url, width, height }. url нужно освободить через revokeObjectURL. */
export async function prepareFile(file) {
  if (VIDEO_TYPES.includes(file.type)) {
    if (file.size > VIDEO_MAX) throw new Error(`Видео «${file.name}» больше 75 МБ`);
    const url = URL.createObjectURL(file);
    return { key: nextKey++, kind: "video", blob: file, url, ...(await readVideoSize(url)) };
  }
  // HEIC и другие форматы пробуем открыть: Safari умеет, остальные покажут ошибку.
  if (PHOTO_TYPES.includes(file.type) || file.type.startsWith("image/")) {
    const photo = await preparePhoto(file);
    return { key: nextKey++, kind: "photo", url: URL.createObjectURL(photo.blob), ...photo };
  }
  throw new Error(`«${file.name}»: можно отправить фото или видео MP4, MOV, WebM`);
}
