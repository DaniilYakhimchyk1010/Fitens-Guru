import { useEffect, useMemo, useState } from "react";
import { api } from "../api/client";
import { ActionBar, Button, useUi } from "./ui";
import { normalizeMediaUrl } from "../utils/mediaUrl";
import { ModerationBadge, formatDateTimeRu } from "../constants/moderation";
import CoachCapacityPanel from "./CoachCapacityPanel";
import "../styles/aggregator.css";

function draftFromCard(card) {
  return {
    firstName: card.firstName || "",
    lastName: card.lastName || "",
    headline: card.headline || "",
    bio: card.bio || "",
    experienceYears: card.experienceYears ?? "",
    city: card.city || "",
    workFormat: card.workFormat || "online",
    specializations: (card.specializations || []).map((s) => s.code),
  };
}

const EMPTY_CERT = { title: "", issuer: "", issuedYear: "", file: null };

/** Что сказать тренеру о текущем статусе и следующем шаге. */
function StatusBanner({ card, onOpenListing }) {
  const { status, comment, submittedAt, moderatedAt } = card.moderation;
  const missing = card.completeness?.missing || [];
  // У каждого статуса — что происходит и что делать дальше (DESIGN_RULES.md, 8.2).
  const text = {
    draft: missing.length
      ? `Карточку видите только вы. Осталось заполнить: ${missing.join(", ")}. Затем отправьте её на проверку.`
      : "Карточка заполнена — отправьте её на проверку. После одобрения и оплаты размещения клиенты найдут вас в каталоге.",
    pending: `Отправлена ${formatDateTimeRu(submittedAt)}. Редактирование закрыто до решения модератора.`,
    approved: "Карточка одобрена. Клиенты видят её в каталоге, пока оплачено размещение.",
    rejected: "Исправьте замечания модератора и отправьте карточку снова.",
    blocked: "Карточка скрыта из каталога, редактирование закрыто. Чтобы разобраться, напишите администратору.",
  }[status];
  return (
    <div className={`coach-card-status coach-card-status--${status}`} role="status">
      <div className="coach-card-status__head">
        <ModerationBadge status={status} />
        {moderatedAt && (status === "approved" || status === "rejected" || status === "blocked") ? (
          <span className="muted">решение {formatDateTimeRu(moderatedAt)}</span>
        ) : null}
      </div>
      {text ? <p>{text}</p> : null}
      {status === "approved" && onOpenListing ? (
        <button type="button" className="link-btn coach-card-status__link" onClick={onOpenListing}>
          Размещение и оплата →
        </button>
      ) : null}
      {comment && (status === "rejected" || status === "blocked") ? (
        <blockquote className="coach-card-status__comment">
          <span className="muted">Комментарий модератора:</span> {comment}
        </blockquote>
      ) : null}
    </div>
  );
}

export default function CoachCardHub({ onOpenListing }) {
  const { confirm } = useUi();
  const [card, setCard] = useState(null);
  const [dicts, setDicts] = useState(null);
  const [draft, setDraft] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [certDraft, setCertDraft] = useState(EMPTY_CERT);
  const [certFormKey, setCertFormKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function applyCard(next) {
    setCard(next);
    setDraft(draftFromCard(next));
    setPhotoFile(null);
    setPhotoPreview("");
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [c, d] = await Promise.all([api.getMyCoachCard(), api.getCoachDictionaries()]);
        if (cancelled) return;
        setDicts(d);
        applyCard(c);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!photoFile) return undefined;
    const url = URL.createObjectURL(photoFile);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const dirty = useMemo(() => {
    if (!card || !draft) return false;
    return photoFile != null || JSON.stringify(draft) !== JSON.stringify(draftFromCard(card));
  }, [card, draft, photoFile]);

  if (loading) return <p className="muted">Загрузка карточки…</p>;
  if (!card || !draft || !dicts) {
    return <div className="error-box" role="alert">{error || "Не удалось загрузить карточку"}</div>;
  }

  const readOnly = !card.canEdit;
  const limits = dicts.limits;
  const photoSrc = photoPreview || normalizeMediaUrl(card.photoUrl);

  function patch(p) {
    setDraft((prev) => ({ ...prev, ...p }));
    setNotice("");
  }

  function toggleIn(list, code, max) {
    if (list.includes(code)) return list.filter((c) => c !== code);
    if (max && list.length >= max) return list;
    return [...list, code];
  }

  async function run(kind, fn, successText) {
    try {
      setBusy(kind);
      setError("");
      setNotice("");
      const next = await fn();
      if (next) applyCard(next);
      if (successText) setNotice(typeof successText === "function" ? successText(next) : successText);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    await run(
      "save",
      async () => {
        const form = new FormData();
        form.set("firstName", draft.firstName);
        form.set("lastName", draft.lastName);
        form.set("headline", draft.headline);
        form.set("bio", draft.bio);
        form.set("experienceYears", String(draft.experienceYears ?? ""));
        form.set("city", draft.city);
        form.set("workFormat", draft.workFormat);
        if (photoFile) form.set("photo", photoFile);
        let next = await api.updateMyCoachCard(form);
        const savedCodes = next.specializations.map((s) => s.code).sort().join();
        if (savedCodes !== [...draft.specializations].sort().join()) {
          next = await api.setMyCoachSpecializations(draft.specializations);
        }
        return next;
      },
      "Изменения сохранены"
    );
  }

  async function handleAddCertificate(e) {
    e.preventDefault();
    await run(
      "cert",
      async () => {
        const form = new FormData();
        form.set("title", certDraft.title);
        form.set("issuer", certDraft.issuer);
        form.set("issuedYear", certDraft.issuedYear);
        if (certDraft.file) form.set("file", certDraft.file);
        const next = await api.addMyCoachCertificate(form);
        setCertDraft(EMPTY_CERT);
        setCertFormKey((k) => k + 1);
        return next;
      },
      "Сертификат добавлен"
    );
  }

  async function handleDeleteCertificate(cert) {
    const ok = await confirm({
      title: `Удалить сертификат «${cert.title}»?`,
      text: cert.isVerified ? "Отметка модератора о проверке тоже пропадёт." : undefined,
      confirmLabel: "Удалить сертификат",
      danger: true,
    });
    if (!ok) return;
    await run("cert", () => api.deleteMyCoachCertificate(cert.id), "Сертификат удалён");
  }

  async function handleSubmit() {
    await run("submit", () => api.submitMyCoachCard(), (next) =>
      next.moderation.status === "approved"
        ? "Карточка одобрена"
        : next.moderation.status === "rejected"
          ? "Карточка не прошла проверку"
          : "Карточка отправлена на проверку"
    );
  }

  return (
    <div className="coach-card-hub">
      <StatusBanner card={card} onOpenListing={onOpenListing} />

      {error ? <div className="error-box" role="alert">{error}</div> : null}
      {notice ? <p className="coach-card-notice" role="status">{notice}</p> : null}

      {/* Отдельная форма: лимит меняется в любом статусе карточки, без модерации. */}
      <CoachCapacityPanel />

      <form className="coach-card-form" onSubmit={handleSave}>
        <fieldset disabled={readOnly || Boolean(busy)} className="coach-card-fieldset">
          <div className="coach-card-form__top">
            <label className="coach-card-photo" title="Загрузить фото">
              {photoSrc ? <img src={photoSrc} alt="Фото тренера" /> : <span>Фото</span>}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
              />
            </label>
            <div className="coach-card-form__names">
              <label className="form-field">
                <span>Имя</span>
                <input value={draft.firstName} maxLength={limits.name} required onChange={(e) => patch({ firstName: e.target.value })} />
              </label>
              <label className="form-field">
                <span>Фамилия</span>
                <input value={draft.lastName} maxLength={limits.name} required onChange={(e) => patch({ lastName: e.target.value })} />
              </label>
            </div>
          </div>

          <label className="form-field">
            <span>
              Короткое описание <small className="muted">{draft.headline.length}/{limits.headline}</small>
            </span>
            <input
              value={draft.headline}
              maxLength={limits.headline}
              placeholder="Например: силовые тренировки и снижение веса для новичков"
              onChange={(e) => patch({ headline: e.target.value })}
            />
          </label>

          <label className="form-field">
            <span>
              О себе <small className="muted">{draft.bio.length}/{limits.bio}, минимум {limits.bioMin}</small>
            </span>
            <textarea
              rows={5}
              value={draft.bio}
              maxLength={limits.bio}
              placeholder="Опыт, подход к тренировкам, с кем работаете, результаты клиентов"
              onChange={(e) => patch({ bio: e.target.value })}
            />
          </label>

          <div className="coach-card-form__row">
            <label className="form-field">
              <span>Опыт, лет</span>
              <input
                type="number"
                min={0}
                max={70}
                inputMode="numeric"
                value={draft.experienceYears}
                onChange={(e) => patch({ experienceYears: e.target.value })}
              />
            </label>
            <label className="form-field">
              <span>Город{draft.workFormat !== "online" ? " (обязательно для офлайн)" : ""}</span>
              <input value={draft.city} maxLength={limits.city} onChange={(e) => patch({ city: e.target.value })} />
            </label>
          </div>

          <div className="form-field">
            <span>Формат работы</span>
            <div className="segmented-tabs coach-card-segmented" role="radiogroup" aria-label="Формат работы">
              {dicts.workFormats.map((f) => (
                <button
                  key={f.code}
                  type="button"
                  role="radio"
                  aria-checked={draft.workFormat === f.code}
                  className={`segmented-tab agg-seg${draft.workFormat === f.code ? " is-active" : ""}`}
                  onClick={() => patch({ workFormat: f.code })}
                >
                  {f.name}
                </button>
              ))}
            </div>
          </div>

          <div className="form-field">
            <span>
              Специализации{" "}
              <small className="muted">
                {draft.specializations.length}/{limits.maxSpecializations}
              </small>
            </span>
            <div className="chip-group">
              {dicts.specializations.map((s) => {
                const on = draft.specializations.includes(s.code);
                const full = !on && draft.specializations.length >= limits.maxSpecializations;
                return (
                  <button
                    key={s.code}
                    type="button"
                    aria-pressed={on}
                    disabled={full}
                    className={`chip${on ? " chip--on" : ""}`}
                    onClick={() => patch({ specializations: toggleIn(draft.specializations, s.code, limits.maxSpecializations) })}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>
          </div>

          {!readOnly ? (
            <ActionBar hint={dirty ? "Есть несохранённые изменения" : null}>
              <Button
                type="submit"
                variant="primary"
                disabled={!dirty || (Boolean(busy) && busy !== "save")}
                loading={busy === "save"}
                loadingText="Сохранение…"
              >
                Сохранить изменения
              </Button>
            </ActionBar>
          ) : null}
        </fieldset>
      </form>

      <section className="coach-card-section" aria-labelledby="coach-card-certs">
        <h3 id="coach-card-certs">Сертификаты и дипломы</h3>
        {card.certificates.length ? (
          <ul className="coach-cert-list">
            {card.certificates.map((c) => (
              <li key={c.id} className="coach-cert">
                <div>
                  <strong>{c.title}</strong>
                  <span className="muted">
                    {[c.issuer, c.issuedYear].filter(Boolean).join(", ")}
                  </span>
                </div>
                <div className="coach-cert__aside">
                  {c.isVerified ? <span className="moderation-badge moderation-badge--ok">Проверен</span> : null}
                  {c.fileUrl ? (
                    <a href={c.fileUrl} target="_blank" rel="noreferrer">
                      Файл
                    </a>
                  ) : null}
                  {!readOnly ? (
                    <button type="button" className="link-btn" disabled={Boolean(busy)} onClick={() => handleDeleteCertificate(c)}>
                      Удалить
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Пока нет сертификатов.</p>
        )}

        {!readOnly ? (
          <form key={certFormKey} className="coach-cert-form" onSubmit={handleAddCertificate}>
            <fieldset disabled={Boolean(busy)} className="coach-card-fieldset">
              <label className="form-field">
                <span>Название</span>
                <input
                  required
                  value={certDraft.title}
                  maxLength={limits.certificateTitle}
                  onChange={(e) => setCertDraft({ ...certDraft, title: e.target.value })}
                />
              </label>
              <div className="coach-card-form__row">
                <label className="form-field">
                  <span>Кем выдан</span>
                  <input
                    value={certDraft.issuer}
                    maxLength={limits.certificateIssuer}
                    onChange={(e) => setCertDraft({ ...certDraft, issuer: e.target.value })}
                  />
                </label>
                <label className="form-field">
                  <span>Год</span>
                  <input
                    type="number"
                    min={1950}
                    max={new Date().getFullYear()}
                    value={certDraft.issuedYear}
                    onChange={(e) => setCertDraft({ ...certDraft, issuedYear: e.target.value })}
                  />
                </label>
              </div>
              <label className="form-field">
                <span>Файл (JPEG, PNG, WebP или PDF, до 10 МБ)</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => setCertDraft({ ...certDraft, file: e.target.files?.[0] || null })}
                />
              </label>
              <div className="coach-card-actions">
                <Button type="submit" variant="secondary" loading={busy === "cert"} loadingText="Добавление…">
                  Добавить сертификат
                </Button>
              </div>
            </fieldset>
          </form>
        ) : null}
      </section>

      {card.moderation.status === "draft" || card.moderation.status === "rejected" ? (
        <section className="coach-card-section coach-card-submit" aria-labelledby="coach-card-submit">
          <h3 id="coach-card-submit">Отправка на проверку</h3>
          {card.completeness.missing.length ? (
            <>
              <p className="muted">Не заполнено:</p>
              <ul className="coach-card-missing">
                {card.completeness.missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </>
          ) : (
            null
          )}
          {dirty ? <p className="muted">Сначала сохраните изменения.</p> : null}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmit();
            }}
          >
            <button type="submit" disabled={!card.canSubmit || dirty || Boolean(busy)}>
              {busy === "submit" ? "Отправка…" : "Отправить на проверку"}
            </button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
