import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../../api/client";
import { useNativeBack } from "../../native";
import { normalizeMediaUrl } from "../../utils/mediaUrl";
import { Avatar, Button, EmptyState, SkeletonList, useUi } from "../ui";
import ChatMedia from "./ChatMedia";
import { FILES_MAX, prepareFile } from "./mediaFiles";

/**
 * Раздел «Чат»: список диалогов и переписка.
 * Десктоп (от 1024 px) — две колонки; телефон — список, а переписка открывается поверх на весь экран.
 * Новые сообщения подтягиваются опросом, пока вкладка видна.
 */

const THREAD_POLL_MS = 4000;
const DIALOGS_POLL_MS = 12000;
const BODY_MAX = 2000;
const NEAR_BOTTOM_PX = 120;

const time = (v) => new Date(v).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
const dayKey = (v) => new Date(v).toDateString();

function dayLabel(value) {
  const d = new Date(value);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Сегодня";
  if (d.toDateString() === yesterday.toDateString()) return "Вчера";
  return d.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: d.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
}

function dialogTime(value) {
  if (dayKey(value) === dayKey(new Date())) return time(value);
  return new Date(value).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
}

function useCompact() {
  const [compact, setCompact] = useState(() => window.matchMedia("(max-width: 1023px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => setCompact(mq.matches);
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return compact;
}

/** Вызывает fn раз в ms, пока вкладка видна, и сразу при возврате на неё. */
function usePolling(fn, ms) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const tick = () => {
      if (!document.hidden) ref.current();
    };
    const timer = setInterval(tick, ms);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [ms]);
}

const MEDIA_LABEL = { photo: "Фото", video: "Видео" };

function previewText({ isMine, body, mediaKind }) {
  const text = [MEDIA_LABEL[mediaKind], body].filter(Boolean).join(": ");
  return isMine ? `Вы: ${text}` : text;
}

/** «2026-12-23» → «среда, 23 декабря». */
function taskDay(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: y === new Date().getFullYear() ? undefined : "numeric",
  });
}

function CrossIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function mergeMessages(prev, next) {
  const known = new Set(prev.map((m) => m.id));
  const added = next.filter((m) => !known.has(m.id));
  return added.length ? [...prev, ...added].sort((a, b) => a.id - b.id) : prev;
}

function Thread({ dialog, side, currentUserId, compact, drafts, onBack, onActivity }) {
  const { toast } = useUi();
  const peer = side === "coach" ? { clientId: dialog.peerId } : { coachId: dialog.peerId };
  const peerRef = useRef(peer);
  const [items, setItems] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [canWrite, setCanWrite] = useState(dialog.canWrite);
  const [peerReadId, setPeerReadId] = useState(0);
  const [error, setError] = useState("");
  const [text, setText] = useState(drafts.current.get(dialog.peerId) || "");
  const [sending, setSending] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [files, setFiles] = useState([]); // выбраны, ещё не отправлены
  const [preparing, setPreparing] = useState(false);
  const [uploads, setUploads] = useState([]); // отправляются: { ...file, body, progress, error, controller }
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef(null);
  const urls = useRef(new Set());
  const queue = useRef(Promise.resolve());
  const scroller = useRef(null);
  const input = useRef(null);
  const stick = useRef(true); // держимся низа, пока пользователь не отлистал вверх
  const anchor = useRef(null); // высота до подгрузки старых сообщений
  const busy = useRef(false);
  const readUpTo = useRef(0);
  const lastId = items?.length ? items[items.length - 1].id : 0;

  const markRead = useCallback(
    async (messages) => {
      const incoming = messages.filter((m) => String(m.senderId) !== String(currentUserId));
      const upTo = incoming.length ? incoming[incoming.length - 1].id : 0;
      if (document.hidden || upTo <= readUpTo.current) return;
      readUpTo.current = upTo;
      try {
        await api.markChatRead({ ...peerRef.current, upTo });
        onActivity();
      } catch {
        readUpTo.current = 0; // повторим при следующем опросе
      }
    },
    [currentUserId, onActivity]
  );

  const loadFirst = useCallback(async () => {
    try {
      setError("");
      const data = await api.getChatMessages(peerRef.current);
      setItems(data.items);
      setHasMore(data.hasMore);
      setCanWrite(data.canWrite);
      setPeerReadId(data.peerReadId);
      markRead(data.items);
    } catch (err) {
      setError(err.message);
    }
  }, [markRead]);
  useEffect(() => {
    loadFirst();
  }, [loadFirst]);

  usePolling(async () => {
    if (!items || busy.current) return;
    busy.current = true;
    try {
      const data = await api.getChatMessages({ ...peerRef.current, after: lastId });
      setCanWrite(data.canWrite);
      setPeerReadId(data.peerReadId);
      if (data.items.length) setItems((prev) => mergeMessages(prev, data.items));
      markRead(data.items.length ? data.items : items);
    } catch {
      /* связь пропала — следующая попытка через несколько секунд */
    } finally {
      busy.current = false;
    }
  }, THREAD_POLL_MS);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !items) return;
    if (anchor.current != null) {
      el.scrollTop += el.scrollHeight - anchor.current;
      anchor.current = null;
    } else if (stick.current) el.scrollTop = el.scrollHeight;
  }, [items, uploads.length, files.length]);

  useEffect(() => {
    const all = urls.current;
    return () => all.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  function release(file) {
    URL.revokeObjectURL(file.url);
    urls.current.delete(file.url);
  }

  async function addFiles(list) {
    const picked = [...list];
    if (!picked.length || preparing) return;
    const room = FILES_MAX - files.length;
    if (picked.length > room) toast(`За раз можно отправить до ${FILES_MAX} файлов`, { tone: "error" });
    setPreparing(true);
    for (const file of picked.slice(0, Math.max(0, room))) {
      try {
        const ready = await prepareFile(file);
        urls.current.add(ready.url);
        setFiles((prev) => [...prev, ready]);
      } catch (err) {
        toast(err.message, { tone: "error" });
      }
    }
    setPreparing(false);
    input.current?.focus();
  }

  const patchUpload = (key, patch) => setUploads((prev) => prev.map((u) => (u.key === key ? { ...u, ...patch } : u)));
  const dropUpload = (item) => {
    setUploads((prev) => prev.filter((u) => u.key !== item.key));
    release(item);
  };

  async function uploadOne(item) {
    if (item.controller.signal.aborted) return;
    const form = new FormData();
    form.append("body", item.body);
    if (item.width) {
      form.append("width", item.width);
      form.append("height", item.height);
    }
    form.append("file", item.blob, item.kind);
    try {
      const message = await api.sendChatMedia(peerRef.current, form, {
        signal: item.controller.signal,
        onProgress: (p) => patchUpload(item.key, { progress: p }),
      });
      setItems((prev) => mergeMessages(prev || [], [message]));
      dropUpload(item);
      onActivity();
    } catch (err) {
      if (err.name === "AbortError") return;
      patchUpload(item.key, { error: err.message });
      toast(err.message, { tone: "error" });
    }
  }
  // Файлы уходят по одному: так сохраняется порядок.
  function enqueue(item) {
    queue.current = queue.current.then(() => uploadOne(item));
  }
  function cancelUpload(item) {
    item.controller.abort();
    dropUpload(item);
  }
  function retryUpload(item) {
    const next = { ...item, error: "", progress: 0, controller: new AbortController() };
    patchUpload(item.key, next);
    enqueue(next);
  }

  // Поле растёт вместе с текстом; высоту ограничивает max-height в стилях.
  useLayoutEffect(() => {
    drafts.current.set(dialog.peerId, text);
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [text, dialog.peerId, drafts, canWrite]);

  async function loadOlder() {
    setLoadingOlder(true);
    try {
      const data = await api.getChatMessages({ ...peerRef.current, before: items[0].id });
      anchor.current = scroller.current.scrollHeight;
      setItems((prev) => mergeMessages(prev, data.items));
      setHasMore(data.hasMore);
    } catch (err) {
      toast(err.message, { tone: "error" });
    } finally {
      setLoadingOlder(false);
    }
  }

  async function send() {
    const body = text.trim();
    if (sending || preparing) return;
    if (files.length) {
      // Подпись — к последнему файлу, она окажется под всеми.
      const batch = files.map((file, i) => ({
        ...file,
        body: i === files.length - 1 ? body : "",
        progress: 0,
        error: "",
        controller: new AbortController(),
      }));
      stick.current = true;
      setUploads((prev) => [...prev, ...batch]);
      setFiles([]);
      setText("");
      batch.forEach(enqueue);
      return;
    }
    if (!body) return;
    setSending(true);
    try {
      const message = await api.sendChatMessage({ ...peerRef.current, body });
      stick.current = true;
      setText("");
      setItems((prev) => mergeMessages(prev || [], [message]));
      onActivity();
    } catch (err) {
      toast(err.message, { tone: "error" });
    } finally {
      setSending(false);
      input.current?.focus();
    }
  }

  const lastMine = items ? [...items].reverse().find((m) => String(m.senderId) === String(currentUserId)) : null;

  return (
    <section
      className={`chat-thread${dragOver ? " is-drop" : ""}`}
      aria-label={`Переписка: ${dialog.name}`}
      onDragOver={(e) => {
        if (!canWrite || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDragOver(false);
      }}
      onDrop={(e) => {
        if (!canWrite || !e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragOver(false);
        addFiles(e.dataTransfer.files);
      }}
    >
      <header className="chat-thread__head">
        {compact ? (
          <Button variant="icon" aria-label="К списку диалогов" onClick={onBack}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </Button>
        ) : null}
        <Avatar src={normalizeMediaUrl(dialog.photoUrl || "")} name={dialog.name} size={40} />
        <h2>{dialog.name}</h2>
      </header>

      <div
        className="chat-thread__scroll"
        ref={scroller}
        role="log"
        aria-live="polite"
        tabIndex={0}
        aria-label="Сообщения"
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
        }}
      >
        {error ? (
          <EmptyState title="Не удалось открыть переписку" text={error} action={<Button onClick={loadFirst}>Повторить</Button>} />
        ) : !items ? (
          <SkeletonList rows={4} avatar={false} />
        ) : !items.length && !uploads.length ? (
          <EmptyState title="Сообщений пока нет" />
        ) : (
          <>
            {hasMore ? (
              <Button variant="text" className="chat-thread__older" loading={loadingOlder} onClick={loadOlder}>
                Показать более ранние
              </Button>
            ) : null}
            {items.map((m, i) => {
              const mine = String(m.senderId) === String(currentUserId);
              const newDay = !i || dayKey(items[i - 1].createdAt) !== dayKey(m.createdAt);
              return (
                <div key={m.id} className="chat-row">
                  {newDay ? <p className="chat-day">{dayLabel(m.createdAt)}</p> : null}
                  <div className={`chat-bubble${mine ? " is-mine" : ""}${m.media ? " has-media" : ""}`}>
                    {m.task ? (
                      <span className="chat-task">
                        <span className="chat-task__label">Комментарий к упражнению</span>
                        <strong>{m.task.title}</strong>
                        {m.task.date ? <span className="chat-task__label">{taskDay(m.task.date)}</span> : null}
                      </span>
                    ) : null}
                    {m.media ? <ChatMedia media={m.media} messageId={m.id} /> : null}
                    {m.body ? <span className="chat-bubble__text">{m.body}</span> : null}
                    <time dateTime={m.createdAt}>{time(m.createdAt)}</time>
                  </div>
                  {m === lastMine ? <p className="chat-state">{peerReadId >= m.id ? "Прочитано" : "Отправлено"}</p> : null}
                </div>
              );
            })}
            {uploads.map((u) => (
              <div key={`u${u.key}`} className="chat-row">
                <div className="chat-bubble is-mine has-media">
                  <ChatMedia media={u} src={u.url} />
                  {u.body ? <span className="chat-bubble__text">{u.body}</span> : null}
                  <span className="chat-upload">
                    {u.error ? (
                      <>
                        <span className="chat-upload__error" role="alert">Не отправлено</span>
                        <Button variant="text" size="sm" onClick={() => retryUpload(u)}>Повторить</Button>
                        <Button variant="text" size="sm" onClick={() => dropUpload(u)}>Удалить</Button>
                      </>
                    ) : (
                      <>
                        <progress value={u.progress} max={1} aria-label="Отправка" />
                        <Button variant="text" size="sm" onClick={() => cancelUpload(u)}>Отменить</Button>
                      </>
                    )}
                  </span>
                </div>
              </div>
            ))}
          </>
        )}
      </div>

      {canWrite ? (
        <form
          className="chat-composer"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          {files.length || preparing ? (
            <ul className="chat-files" aria-label="Выбранные файлы">
              {files.map((file) => (
                <li key={file.key}>
                  {file.kind === "video" ? (
                    <video src={`${file.url}#t=0.1`} muted playsInline preload="metadata" aria-label="Видео" />
                  ) : (
                    <img src={file.url} alt="Фото" />
                  )}
                  <button
                    type="button"
                    className="ui-raw"
                    aria-label={`Убрать: ${MEDIA_LABEL[file.kind].toLowerCase()}`}
                    onClick={() => {
                      setFiles((prev) => prev.filter((x) => x.key !== file.key));
                      release(file);
                    }}
                  >
                    <CrossIcon />
                  </button>
                </li>
              ))}
              {preparing ? <li className="chat-files__wait muted">Загрузка…</li> : null}
            </ul>
          ) : null}
          <input
            ref={fileInput}
            type="file"
            accept="image/*,video/*"
            multiple
            hidden
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <Button variant="icon" className="chat-composer__attach" aria-label="Прикрепить фото или видео" onClick={() => fileInput.current?.click()}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.6-7.6" />
            </svg>
          </Button>
          <textarea
            ref={input}
            rows={1}
            value={text}
            maxLength={BODY_MAX}
            placeholder={files.length ? "Подпись" : "Сообщение"}
            aria-label={files.length ? "Подпись" : "Сообщение"}
            onPaste={(e) => {
              if (!e.clipboardData.files.length) return;
              e.preventDefault();
              addFiles(e.clipboardData.files);
            }}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // На телефоне Enter — новая строка, отправка только кнопкой.
              if (e.key !== "Enter" || e.shiftKey || compact || e.nativeEvent.isComposing) return;
              e.preventDefault();
              send();
            }}
          />
          <Button type="submit" variant="primary" className="chat-composer__send" aria-label="Отправить" disabled={(!text.trim() && !files.length) || sending || preparing}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 19V5M6 11l6-6 6 6" />
            </svg>
          </Button>
        </form>
      ) : (
        <p className="chat-closed">Чат закрыт. Писать можно, пока идёт сотрудничество с чатом в тарифе.</p>
      )}
    </section>
  );
}

export default function ChatHub({ side, currentUserId, openPeerId, onPeerOpened, onUnreadChange }) {
  const { toast } = useUi();
  const compact = useCompact();
  const [dialogs, setDialogs] = useState(null);
  const [error, setError] = useState("");
  const [peerId, setPeerId] = useState(null);
  const [query, setQuery] = useState("");
  const drafts = useRef(new Map());
  const autoOpened = useRef(false);

  const load = useCallback(async () => {
    try {
      const rows = await api.getChatDialogs();
      setError("");
      setDialogs(rows);
      onUnreadChange?.(rows.reduce((n, d) => n + d.unread, 0));
    } catch (err) {
      setError(err.message);
    }
  }, [onUnreadChange]);
  useEffect(() => {
    load();
  }, [load]);
  usePolling(load, DIALOGS_POLL_MS);

  // Из карточки клиента просят открыть конкретный диалог.
  useEffect(() => {
    if (openPeerId == null || !dialogs) return;
    if (dialogs.some((d) => String(d.peerId) === String(openPeerId))) {
      autoOpened.current = true;
      setPeerId(Number(openPeerId));
    } else toast("Чат не входит в тариф этого клиента", { tone: "error" });
    onPeerOpened?.();
  }, [openPeerId, dialogs, onPeerOpened, toast]);

  // Единственный диалог открываем сразу; на десктопе — верхний.
  useEffect(() => {
    if (!dialogs?.length || autoOpened.current || openPeerId != null) return;
    autoOpened.current = true;
    if (!compact || dialogs.length === 1) setPeerId(dialogs[0].peerId);
  }, [dialogs, compact, openPeerId]);

  const current = dialogs?.find((d) => d.peerId === peerId) || null;
  const closeThread = useCallback(() => {
    setPeerId(null);
    load();
  }, [load]);
  useNativeBack(compact && Boolean(current), closeThread);

  if (error && !dialogs) {
    return <EmptyState title="Не удалось загрузить чат" text={error} action={<Button onClick={load}>Повторить</Button>} />;
  }
  if (!dialogs) return <SkeletonList rows={4} />;
  if (!dialogs.length) {
    return (
      <EmptyState
        title="Переписок пока нет"
        text={side === "coach" ? "Здесь появятся клиенты, у которых чат входит в тариф." : "Чат откроется, когда у вас будет тренер с чатом в тарифе."}
      />
    );
  }

  const q = query.trim().toLowerCase();
  const visible = q ? dialogs.filter((d) => d.name.toLowerCase().includes(q)) : dialogs;
  const thread = current ? (
    <Thread
      key={current.peerId}
      dialog={current}
      side={side}
      currentUserId={currentUserId}
      compact={compact}
      drafts={drafts}
      onBack={closeThread}
      onActivity={load}
    />
  ) : null;

  return (
    <div className="chat-hub">
      <div className="chat-list">
        {dialogs.length > 6 ? (
          <input type="search" value={query} placeholder="Найти по имени" aria-label="Найти по имени" onChange={(e) => setQuery(e.target.value)} />
        ) : null}
        <ul>
          {visible.map((d) => (
            <li key={d.peerId}>
              <button
                type="button"
                className={`ui-raw chat-dialog${d.peerId === peerId ? " is-on" : ""}`}
                aria-current={d.peerId === peerId ? "true" : undefined}
                onClick={() => setPeerId(d.peerId)}
              >
                <Avatar src={normalizeMediaUrl(d.photoUrl || "")} name={d.name} size={44} />
                <span className="chat-dialog__body">
                  <span className="chat-dialog__name">{d.name}</span>
                  <span className="chat-dialog__last muted">
                    {d.lastMessage ? previewText(d.lastMessage) : "Сообщений пока нет"}
                  </span>
                </span>
                <span className="chat-dialog__side">
                  {d.lastMessage ? <time className="muted">{dialogTime(d.lastMessage.createdAt)}</time> : null}
                  {d.unread ? (
                    <span className="chat-dialog__unread">
                      {d.unread > 99 ? "99+" : d.unread}
                      <span className="visually-hidden"> непрочитанных</span>
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!visible.length ? <p className="muted chat-list__empty">Никого не найдено</p> : null}
      </div>
      {compact
        ? thread && createPortal(<div className="chat-screen">{thread}</div>, document.body)
        : thread || <div className="chat-thread chat-thread--empty muted">Выберите диалог</div>}
    </div>
  );
}
