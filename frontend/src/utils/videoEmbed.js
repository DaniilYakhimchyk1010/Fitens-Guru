/** Ссылка YouTube → адрес встроенного плеера (youtube-nocookie: без рекламных cookie до запуска). */
export function youtubeEmbedUrl(url) {
  if (!url || typeof url !== "string") return null;
  const m =
    url.match(/youtu\.be\/([\w-]{11})/i) ||
    url.match(/youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)([\w-]{11})/i);
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0` : null;
}
