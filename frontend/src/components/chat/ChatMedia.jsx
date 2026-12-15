import { useState } from "react";
import { api } from "../../api/client";
import Layer from "../ui/Layer";
import { Button } from "../ui";

const MAX_W = 300;
const MAX_H = 360;

/** Размер кадра в переписке: место занято до загрузки файла, и лента не прыгает. */
function frameSize({ width, height }) {
  if (!width || !height) return { width: 240, aspectRatio: "4 / 3" };
  const scale = Math.min(MAX_W / width, MAX_H / height, 1);
  return { width: Math.max(120, Math.round(width * scale)), aspectRatio: `${width} / ${height}` };
}

/** Фото или видео сообщения. src — локальный файл, пока он отправляется. */
export default function ChatMedia({ media, messageId, src }) {
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const url = src || api.chatMediaUrl(messageId);

  if (failed) {
    return (
      <a className="chat-media chat-media--failed" href={url} target="_blank" rel="noreferrer">
        {media.kind === "video" ? "Видео не открывается в этом браузере. Скачать" : "Фото не загрузилось. Открыть"}
      </a>
    );
  }
  if (media.kind === "video") {
    return (
      <video
        className="chat-media"
        style={frameSize(media)}
        src={`${url}#t=0.1`}
        controls
        playsInline
        preload="metadata"
        aria-label="Видео"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <>
      <button type="button" className="ui-raw chat-media" style={frameSize(media)} aria-label="Открыть фото" onClick={() => setOpen(true)}>
        <img src={url} alt="" onError={() => setFailed(true)} />
      </button>
      <Layer open={open} onClose={() => setOpen(false)} kind="media" panelClassName="chat-viewer">
        <Button variant="icon" className="chat-viewer__close" aria-label="Закрыть" onClick={() => setOpen(false)}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </Button>
        <img src={url} alt="Фото из переписки" onClick={() => setOpen(false)} />
      </Layer>
    </>
  );
}
