/**
 * Ссылка на видео упражнения с внешнего сервиса. Разрешены YouTube, Rutube и VK Видео —
 * их плеер встраивается в инструкцию (YouTube) или открывается по ссылке.
 * Пустое значение — null (ссылку убрать), иначе ошибка 400 при неподходящем адресе.
 */
const ALLOWED_HOSTS = [
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "rutube.ru",
  "www.rutube.ru",
  "vk.com",
  "www.vk.com",
  "vkvideo.ru",
  "www.vkvideo.ru",
];

function parseExternalVideoUrl(value) {
  const raw = value == null ? "" : String(value).trim();
  if (!raw) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    url = null;
  }
  if (!url || !/^https?:$/.test(url.protocol) || !ALLOWED_HOSTS.includes(url.hostname.toLowerCase())) {
    const error = new Error("Ссылка на видео: укажите адрес YouTube, Rutube или VK Видео");
    error.statusCode = 400;
    throw error;
  }
  url.protocol = "https:";
  return url.toString();
}

module.exports = { parseExternalVideoUrl };
