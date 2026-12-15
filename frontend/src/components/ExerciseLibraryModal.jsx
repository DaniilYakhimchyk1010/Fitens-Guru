import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/client";
import { Button, Field, useUi } from "./ui";
import Layer from "./ui/Layer";
import ExerciseInstructionRichText from "./ExerciseInstructionRichText";
import { MUSCLE_GROUPS, muscleGroupLabel } from "../constants/muscleGroups";
import { LOAD_TYPES, loadTypeLabel } from "../constants/loadTypes";
import { normalizeMediaUrl } from "../utils/mediaUrl";
import { youtubeEmbedUrl } from "../utils/videoEmbed";
import { htmlToMarkup, markupToHtml } from "../utils/instructionMarkup";

/**
 * Библиотека упражнений администратора.
 * Десктоп (от 1024 px): список слева, редактор справа.
 * Телефон: экран списка → экран редактора с кнопкой «Назад»; сохранение — в закреплённой панели внизу.
 */

const EMPTY_DRAFT = {
  name: "",
  muscleGroup: "",
  loadType: "weighted",
  description: "",
  instruction: "",
  videoMode: "link",
  videoUrl: "",
};

const isUploaded = (url) => String(url || "").includes("/api/uploads/");

function draftFromExercise(row) {
  const video = row.media_video_url || "";
  return {
    name: row.name || "",
    muscleGroup: row.muscle_group || "other",
    loadType: row.load_type || (row.muscle_group === "cardio" ? "cardio" : "weighted"),
    description: row.description || "",
    instruction: htmlToMarkup(row.instruction_text || ""),
    videoMode: video && isUploaded(video) ? "file" : "link",
    videoUrl: video && !isUploaded(video) ? video : "",
  };
}

function Thumb({ src, name }) {
  return (
    <span className="exlib-thumb" aria-hidden="true" style={src ? { backgroundImage: `url(${src})` } : undefined}>
      {src ? null : (name || "?").charAt(0).toUpperCase()}
    </span>
  );
}

function Segmented({ label, value, options, onChange }) {
  return (
    <div className="exlib-segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={`ui-raw exlib-segmented__item${value === o.value ? " is-on" : ""}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function VideoPreview({ url }) {
  const embed = youtubeEmbedUrl(url);
  if (embed) {
    return <iframe className="exlib-video" src={embed} title="Видео упражнения" loading="lazy" allowFullScreen />;
  }
  if (isUploaded(url) || /\.(mp4|webm|mov)(\?|$)/i.test(url)) {
    return <video className="exlib-video" controls preload="metadata" src={normalizeMediaUrl(url)} />;
  }
  return (
    <a className="exlib-video-link" href={url} target="_blank" rel="noreferrer">
      Открыть видео
    </a>
  );
}

export default function ExerciseLibraryModal({ open, onClose, exercises = [], onAfterSave }) {
  const { confirm, toast } = useUi();
  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const nameRef = useRef(null);

  // view: "list" | "edit" — на телефоне виден один экран, на десктопе оба.
  const [view, setView] = useState("list");
  const [selectedId, setSelectedId] = useState(null); // null + view=edit → новое упражнение
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [baseline, setBaseline] = useState(EMPTY_DRAFT);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [removeImage, setRemoveImage] = useState(false);
  const [videoFile, setVideoFile] = useState(null);
  const [removeVideo, setRemoveVideo] = useState(false);
  const [instructionTab, setInstructionTab] = useState("edit");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("ALL");
  const [gapFilter, setGapFilter] = useState(""); // "" | "video" | "image"

  const selected = exercises.find((e) => String(e.id) === String(selectedId)) || null;
  const editing = creating || Boolean(selected);

  const dirty =
    JSON.stringify(draft) !== JSON.stringify(baseline) || Boolean(imageFile) || Boolean(videoFile) || removeImage || removeVideo;

  useEffect(() => {
    if (!open) return;
    setView("list");
    setSelectedId(null);
    setCreating(false);
    resetForm(EMPTY_DRAFT);
    setQuery("");
    setGroup("ALL");
    setGapFilter("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => () => imagePreview && URL.revokeObjectURL(imagePreview), [imagePreview]);

  function resetForm(next) {
    setDraft(next);
    setBaseline(next);
    setImageFile(null);
    setImagePreview("");
    setRemoveImage(false);
    setVideoFile(null);
    setRemoveVideo(false);
    setErrors({});
    setInstructionTab("edit");
    if (imageInputRef.current) imageInputRef.current.value = "";
    if (videoInputRef.current) videoInputRef.current.value = "";
  }

  async function confirmDiscard() {
    if (!dirty) return true;
    return confirm({
      title: "Выйти без сохранения?",
      text: "Изменения в упражнении пропадут.",
      confirmLabel: "Выйти без сохранения",
      danger: true,
    });
  }

  async function openExercise(row) {
    if (String(row.id) === String(selectedId) && !creating) {
      setView("edit");
      return;
    }
    if (!(await confirmDiscard())) return;
    setCreating(false);
    setSelectedId(row.id);
    resetForm(draftFromExercise(row));
    setView("edit");
  }

  async function startCreate() {
    if (!(await confirmDiscard())) return;
    setSelectedId(null);
    setCreating(true);
    resetForm(EMPTY_DRAFT);
    setView("edit");
    requestAnimationFrame(() => nameRef.current?.focus());
  }

  async function backToList() {
    if (!(await confirmDiscard())) return;
    if (creating) setCreating(false);
    if (selected) resetForm(draftFromExercise(selected));
    setView("list");
  }

  async function handleClose() {
    if (!(await confirmDiscard())) return;
    onClose();
  }

  const set = (patch) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      Object.keys(patch).forEach((k) => delete next[k]);
      return next;
    });
  };

  const groupsPresent = useMemo(() => {
    const counts = new Map();
    exercises.forEach((e) => counts.set(e.muscle_group || "other", (counts.get(e.muscle_group || "other") || 0) + 1));
    return MUSCLE_GROUPS.filter((g) => counts.has(g.value)).map((g) => ({ ...g, count: counts.get(g.value) }));
  }, [exercises]);

  const gaps = useMemo(
    () => ({
      video: exercises.filter((e) => !e.media_video_url).length,
      image: exercises.filter((e) => !e.media_image_url).length,
    }),
    [exercises]
  );

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises
      .filter((e) => group === "ALL" || (e.muscle_group || "other") === group)
      .filter((e) => (gapFilter === "video" ? !e.media_video_url : gapFilter === "image" ? !e.media_image_url : true))
      .filter((e) => !q || String(e.name || "").toLowerCase().includes(q))
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ru"));
  }, [exercises, query, group, gapFilter]);

  function validate() {
    const next = {};
    if (!draft.name.trim()) next.name = "Введите название";
    if (!draft.muscleGroup) next.muscleGroup = "Выберите группу мышц";
    if (!draft.instruction.trim()) next.instruction = "Опишите технику выполнения";
    if (draft.videoMode === "link" && draft.videoUrl.trim() && !/^https?:\/\//i.test(draft.videoUrl.trim())) {
      next.videoUrl = "Ссылка должна начинаться с https://";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSave(e) {
    e?.preventDefault();
    if (!validate()) {
      if (window.matchMedia("(max-width: 1023px)").matches) toast("Проверьте выделенные поля", { tone: "error" });
      return;
    }
    const fd = new FormData();
    fd.append("name", draft.name.trim());
    fd.append("muscleGroup", draft.muscleGroup);
    fd.append("loadType", draft.muscleGroup === "cardio" ? "cardio" : draft.loadType);
    fd.append("description", draft.description.trim());
    fd.append("instructionText", markupToHtml(draft.instruction));
    if (imageFile) fd.append("image", imageFile);
    else if (removeImage) fd.append("clearImage", "true");
    if (draft.videoMode === "file") {
      if (videoFile) fd.append("video", videoFile);
      else if (removeVideo) fd.append("clearVideo", "true");
    } else if (draft.videoUrl.trim()) {
      fd.append("videoUrl", draft.videoUrl.trim());
    } else if (selected?.media_video_url && !isUploaded(selected.media_video_url)) {
      // Загруженный файл удаляется только кнопкой «Убрать видео», а не сменой вкладки.
      fd.append("clearVideo", "true");
    }

    setSaving(true);
    try {
      const saved = creating ? await api.createExercise(fd) : await api.patchExercise(selected.id, fd);
      await onAfterSave?.();
      toast(creating ? "Упражнение добавлено" : "Изменения сохранены");
      setCreating(false);
      if (saved?.id != null) setSelectedId(saved.id);
      resetForm(saved ? draftFromExercise(saved) : draft);
    } catch (err) {
      toast(err.message || "Не удалось сохранить упражнение", { tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!selected) return;
    const ok = await confirm({
      title: `Удалить «${selected.name}»?`,
      text: "Упражнение пропадёт из библиотеки. Если оно есть в шаблоне программы, удалить не получится.",
      confirmLabel: "Удалить упражнение",
      danger: true,
    });
    if (!ok) return;
    setSaving(true);
    try {
      await api.deleteExercise(selected.id);
      await onAfterSave?.();
      toast("Упражнение удалено");
      setSelectedId(null);
      resetForm(EMPTY_DRAFT);
      setView("list");
    } catch (err) {
      toast(err.message || "Не удалось удалить упражнение", { tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  function pickImage(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setRemoveImage(false);
  }

  const currentImage = removeImage ? "" : imagePreview || normalizeMediaUrl(selected?.media_image_url || "");
  const storedVideo = selected?.media_video_url || "";
  const shownVideo =
    draft.videoMode === "link"
      ? draft.videoUrl.trim()
      : removeVideo || videoFile
        ? ""
        : isUploaded(storedVideo)
          ? storedVideo
          : "";
  const title = creating ? "Новое упражнение" : selected?.name || "Библиотека упражнений";

  return (
    <Layer open={open} onClose={handleClose} kind="sheet" labelledBy="exlib-title" panelClassName="exlib">
      <div className="exlib__frame" data-view={view}>
        <header className="exlib__head">
          <Button variant="icon" className="exlib__back" aria-label="К списку упражнений" onClick={backToList}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </Button>
          <h2 id="exlib-title" className="exlib__title">
            <span className="exlib__title-list">Библиотека упражнений</span>
            <span className="exlib__title-edit">{title}</span>
          </h2>
          <Button variant="icon" aria-label="Закрыть библиотеку" onClick={handleClose}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </Button>
        </header>

        <div className="exlib__body">
          {/* ——— Список ——— */}
          <section className="exlib__list" aria-label="Список упражнений">
            <div className="exlib__tools">
              <input
                type="search"
                className="exlib__search"
                value={query}
                placeholder="Поиск по названию"
                aria-label="Поиск по названию"
                onChange={(e) => setQuery(e.target.value)}
              />
              <Button variant="primary" onClick={startCreate}>
                Новое упражнение
              </Button>
            </div>
            <div className="exlib__chips" role="group" aria-label="Фильтр">
              <button type="button" className={`ui-raw exlib-chip${group === "ALL" && !gapFilter ? " is-on" : ""}`} onClick={() => { setGroup("ALL"); setGapFilter(""); }}>
                Все <span>{exercises.length}</span>
              </button>
              {groupsPresent.map((g) => (
                <button key={g.value} type="button" className={`ui-raw exlib-chip${group === g.value ? " is-on" : ""}`} onClick={() => setGroup(group === g.value ? "ALL" : g.value)}>
                  {g.label} <span>{g.count}</span>
                </button>
              ))}
              {gaps.video ? (
                <button type="button" className={`ui-raw exlib-chip exlib-chip--gap${gapFilter === "video" ? " is-on" : ""}`} onClick={() => setGapFilter(gapFilter === "video" ? "" : "video")}>
                  Без видео <span>{gaps.video}</span>
                </button>
              ) : null}
              {gaps.image ? (
                <button type="button" className={`ui-raw exlib-chip exlib-chip--gap${gapFilter === "image" ? " is-on" : ""}`} onClick={() => setGapFilter(gapFilter === "image" ? "" : "image")}>
                  Без фото <span>{gaps.image}</span>
                </button>
              ) : null}
            </div>

            {list.length === 0 ? (
              <p className="exlib__empty muted">{exercises.length ? "Ничего не найдено" : "Библиотека пуста"}</p>
            ) : (
              <ul className="exlib__rows">
                {list.map((row) => {
                  const active = !creating && String(row.id) === String(selectedId);
                  return (
                    <li key={row.id}>
                      <button type="button" className={`ui-raw exlib-row${active ? " is-active" : ""}`} aria-current={active ? "true" : undefined} onClick={() => openExercise(row)}>
                        <Thumb src={normalizeMediaUrl(row.media_image_url || "")} name={row.name} />
                        <span className="exlib-row__text">
                          <span className="exlib-row__name">{row.name}</span>
                          <span className="exlib-row__meta">
                            {muscleGroupLabel(row.muscle_group)}, {loadTypeLabel(row.load_type).toLowerCase()}
                          </span>
                        </span>
                        {!row.media_video_url ? <span className="exlib-row__flag">нет видео</span> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* ——— Редактор ——— */}
          <section className="exlib__editor" aria-label="Редактор упражнения">
            {!editing ? (
              <div className="exlib__placeholder">
                <p className="exlib__placeholder-title">Выберите упражнение в списке</p>
                <Button variant="secondary" onClick={startCreate}>
                  Новое упражнение
                </Button>
              </div>
            ) : (
              <form className="exlib-form" onSubmit={handleSave} noValidate>
                <div className="exlib-form__scroll">
                  <fieldset className="exlib-card">
                    <legend className="exlib-card__title">Основное</legend>
                    <Field label="Название" error={errors.name} value={draft.name} maxLength={150}>
                      <input ref={nameRef} value={draft.name} placeholder="Жим штанги лёжа" autoComplete="off" onChange={(e) => set({ name: e.target.value })} />
                    </Field>
                    <div className="form-field">
                      <span className="form-field__label">Группа мышц</span>
                      <div className="exlib-choice" role="radiogroup" aria-label="Группа мышц">
                        {MUSCLE_GROUPS.map((g) => (
                          <button
                            key={g.value}
                            type="button"
                            role="radio"
                            aria-checked={draft.muscleGroup === g.value}
                            className={`ui-raw exlib-chip${draft.muscleGroup === g.value ? " is-on" : ""}`}
                            onClick={() => set({ muscleGroup: g.value, loadType: g.value === "cardio" ? "cardio" : draft.loadType === "cardio" ? "weighted" : draft.loadType })}
                          >
                            {g.label}
                          </button>
                        ))}
                      </div>
                      {errors.muscleGroup ? <p className="form-field__error">{errors.muscleGroup}</p> : null}
                    </div>
                    {draft.muscleGroup !== "cardio" ? (
                      <div className="form-field">
                        <span className="form-field__label">Нагрузка</span>
                        <Segmented
                          label="Нагрузка"
                          value={draft.loadType}
                          options={LOAD_TYPES.filter((t) => t.value !== "cardio").map((t) => ({ value: t.value, label: t.value === "weighted" ? "С весом" : "Вес тела" }))}
                          onChange={(v) => set({ loadType: v })}
                        />
                      </div>
                    ) : null}
                    <Field label="Коротко об упражнении" value={draft.description} maxLength={200}>
                      <textarea rows={2} value={draft.description} placeholder="Базовое упражнение для груди и трицепса" onChange={(e) => set({ description: e.target.value })} />
                    </Field>
                  </fieldset>

                  <fieldset className="exlib-card">
                    <legend className="exlib-card__title">Техника выполнения</legend>
                    <Segmented
                      label="Режим"
                      value={instructionTab}
                      options={[
                        { value: "edit", label: "Текст" },
                        { value: "preview", label: "Как увидит клиент" },
                      ]}
                      onChange={setInstructionTab}
                    />
                    {instructionTab === "edit" ? (
                      <Field label="Инструкция" error={errors.instruction} hint="## заголовок, - пункт списка, 1. шаг, *курсив*, **жирный**">
                        <textarea
                          className="exlib-instruction"
                          rows={14}
                          value={draft.instruction}
                          placeholder={"## Исходное положение\n- Стопы на ширине плеч\n\n## Выполнение\n1. Опуститесь вниз\n2. Вернитесь в исходное положение"}
                          onChange={(e) => set({ instruction: e.target.value })}
                        />
                      </Field>
                    ) : (
                      <div className="exlib-preview instruction-sheet__article">
                        <ExerciseInstructionRichText html={markupToHtml(draft.instruction)} />
                      </div>
                    )}
                  </fieldset>

                  <fieldset className="exlib-card">
                    <legend className="exlib-card__title">Фото</legend>
                    <div className="exlib-media">
                      {currentImage ? <img className="exlib-media__img" src={currentImage} alt="" /> : <div className="exlib-media__none">Нет фото</div>}
                      <div className="exlib-media__actions">
                        <input ref={imageInputRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp" className="visually-hidden" id="exlib-image" onChange={pickImage} />
                        <Button variant="secondary" onClick={() => imageInputRef.current?.click()}>
                          {currentImage ? "Заменить фото" : "Загрузить фото"}
                        </Button>
                        {currentImage ? (
                          <Button
                            variant="text"
                            onClick={() => {
                              if (imagePreview) URL.revokeObjectURL(imagePreview);
                              setImageFile(null);
                              setImagePreview("");
                              setRemoveImage(Boolean(selected?.media_image_url));
                              if (imageInputRef.current) imageInputRef.current.value = "";
                            }}
                          >
                            Убрать фото
                          </Button>
                        ) : null}
                        <p className="muted exlib-media__hint">JPEG, PNG, GIF или WebP</p>
                      </div>
                    </div>
                  </fieldset>

                  <fieldset className="exlib-card">
                    <legend className="exlib-card__title">Видео</legend>
                    <Segmented
                      label="Источник видео"
                      value={draft.videoMode}
                      options={[
                        { value: "link", label: "Ссылка" },
                        { value: "file", label: "Файл" },
                      ]}
                      onChange={(v) => set({ videoMode: v })}
                    />
                    {draft.videoMode === "link" ? (
                      <Field label="Ссылка на видео" error={errors.videoUrl} hint="YouTube, Rutube или VK Видео">
                        <input type="url" inputMode="url" value={draft.videoUrl} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => set({ videoUrl: e.target.value })} />
                      </Field>
                    ) : (
                      <div className="exlib-media__actions">
                        <input
                          ref={videoInputRef}
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime"
                          className="visually-hidden"
                          id="exlib-video"
                          onChange={(e) => {
                            setVideoFile(e.target.files?.[0] || null);
                            setRemoveVideo(false);
                          }}
                        />
                        <Button variant="secondary" onClick={() => videoInputRef.current?.click()}>
                          {videoFile || isUploaded(storedVideo) ? "Заменить файл" : "Загрузить файл"}
                        </Button>
                        {videoFile ? <p className="exlib-media__hint">{videoFile.name}</p> : null}
                        {isUploaded(storedVideo) && !removeVideo && !videoFile ? (
                          <Button variant="text" onClick={() => setRemoveVideo(true)}>
                            Убрать видео
                          </Button>
                        ) : null}
                        <p className="muted exlib-media__hint">MP4, WebM или MOV</p>
                      </div>
                    )}
                    {shownVideo ? <VideoPreview url={shownVideo} /> : null}
                  </fieldset>
                </div>

                <div className="exlib-form__bar">
                  {selected && !creating ? (
                    <Button variant="text" className="exlib-form__delete" disabled={saving} onClick={handleDelete}>
                      Удалить
                    </Button>
                  ) : null}
                  <span className="exlib-form__state muted">{dirty ? "Есть несохранённые изменения" : ""}</span>
                  <Button type="submit" variant="primary" loading={saving} loadingText="Сохранение…" disabled={!dirty && !creating}>
                    {creating ? "Добавить упражнение" : "Сохранить"}
                  </Button>
                </div>
              </form>
            )}
          </section>
        </div>
      </div>
    </Layer>
  );
}
