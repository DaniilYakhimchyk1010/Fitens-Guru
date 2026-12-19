import { useEffect, useMemo } from "react";
import ExerciseInstructionRichText from "./ExerciseInstructionRichText";
import { normalizeMediaUrl } from "../utils/mediaUrl";
import { youtubeEmbedUrl } from "../utils/videoEmbed";
import { formatNumber } from "../utils/intInput";

function isEmbeddedVideoUrl(url) {
  if (!url || typeof url !== "string") return false;
  if (/youtube\.com|youtu\.be|vk\.com\/video|rutube\.ru/i.test(url)) return false;
  return /\.(mp4|webm|mov)(\?|$)/i.test(url) || url.includes("/api/uploads/exercises/");
}

function fmt(v, unit = "") {
  return v != null && v !== "" ? `${formatNumber(v)}${unit ? ` ${unit}` : ""}` : "—";
}

export default function ExerciseInstructionSheet({
  open,
  todo,
  activeTab,
  onTabChange,
  onClose,
  historyItems = [],
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const progressPoints = useMemo(() => {
    const rows = (historyItems || [])
      .filter((h) => h.weightKg != null && h.weightKg !== "")
      .slice(0, 8)
      .reverse();
    if (rows.length === 0) return [];
    const values = rows.map((r) => Number(r.weightKg));
    const max = Math.max(...values, 1);
    return rows.map((r) => ({
      ...r,
      pct: Math.max(8, Math.round((Number(r.weightKg) / max) * 100)),
    }));
  }, [historyItems]);

  if (!open || !todo) return null;

  const title = todo.exercise_name || todo.title || "Упражнение";
  const hasImage = Boolean(todo.exercise_media_image_url);
  const hasVideo = Boolean(todo.exercise_media_video_url);
  const tabs = [
    { id: "about", label: "Об упражнении" },
    { id: "history", label: "История" },
    { id: "progress", label: "Прогресс" },
  ];
  const tab = tabs.some((t) => t.id === activeTab) ? activeTab : "about";

  return (
    <div className="instruction-sheet-root" role="presentation">
      <div className="instruction-sheet-backdrop" role="presentation" onClick={onClose} />
      <div
        className="instruction-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="instruction-sheet-title"
      >
        <header className="instruction-sheet__head">
          <div>
            <h2 id="instruction-sheet-title">{title}</h2>
          </div>
          <button
            type="button"
            className="instruction-sheet__close"
            aria-label="Закрыть"
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <div className="instruction-sheet__tabs" role="tablist" aria-label="Разделы">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`instruction-sheet__tab${tab === item.id ? " is-active" : ""}`}
              onClick={() => onTabChange(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="instruction-sheet__body">
          {tab === "about" ? (
            <div className="instruction-sheet__about">
              <article className="instruction-sheet__article">
                <ExerciseInstructionRichText
                  html={todo.exercise_instruction_text}
                  fallbackPlain={todo.exercise_library_description}
                />
              </article>
              {(hasImage || hasVideo) && (
                <div className="instruction-sheet__media-row">
                  {hasImage ? (
                    <figure className="instruction-sheet__media">
                      <img
                        src={normalizeMediaUrl(todo.exercise_media_image_url)}
                        alt={`Иллюстрация: ${title}`}
                        loading="lazy"
                      />
                    </figure>
                  ) : null}
                  {hasVideo ? (
                    <figure className="instruction-sheet__media">
                      {youtubeEmbedUrl(todo.exercise_media_video_url) ? (
                        <iframe
                          className="instruction-sheet__video-embed"
                          src={youtubeEmbedUrl(todo.exercise_media_video_url)}
                          title={`Видео: ${title}`}
                          loading="lazy"
                          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                          allowFullScreen
                        />
                      ) : isEmbeddedVideoUrl(todo.exercise_media_video_url) ? (
                        <video controls preload="metadata" src={normalizeMediaUrl(todo.exercise_media_video_url)} />
                      ) : (
                        <a href={normalizeMediaUrl(todo.exercise_media_video_url)} target="_blank" rel="noreferrer">
                          Открыть видео
                        </a>
                      )}
                    </figure>
                  ) : null}
                </div>
              )}
            </div>
          ) : null}

          {tab === "history" ? (
            <div className="lyfta-history">
              {historyItems.length === 0 ? (
                <p className="muted">Пока нет сохранённых подходов по этому упражнению.</p>
              ) : (
                <ul>
                  {historyItems.map((row) => (
                    <li key={row.id}>
                      <strong>{row.dateLabel}</strong>
                      <span>
                        {fmt(row.sets)} × {fmt(row.reps)}, {fmt(row.weightKg, "кг")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          {tab === "progress" ? (
            <div className="lyfta-progress">
              {progressPoints.length === 0 ? (
                <p className="muted">График появится после нескольких отметок с весом.</p>
              ) : (
                <>
                  <div className="lyfta-progress__bars" aria-hidden="true">
                    {progressPoints.map((p) => (
                      <div key={p.id} className="lyfta-progress__col">
                        <div className="lyfta-progress__bar" style={{ height: `${p.pct}%` }} />
                        <span>{p.dateShort}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : null}
        </div>

        <footer className="instruction-sheet__foot">
          <div className="instruction-sheet__plan">
            <span>План</span>
            <strong>
              {fmt(todo.planned_sets)} × {fmt(todo.planned_reps)}
              {todo.planned_weight_kg != null ? `, ${fmt(todo.planned_weight_kg, "кг")}` : ""}
            </strong>
          </div>
          <button type="button" className="client-workout-submit-btn" onClick={onClose}>
            К тренировке
          </button>
        </footer>
      </div>
    </div>
  );
}
