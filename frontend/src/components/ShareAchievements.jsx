import { useEffect, useMemo, useState } from "react";
import { Button, Sheet, useUi } from "./ui";
import { isNativeApp } from "../native";
import { plural } from "./workouts/workoutFormat";

/**
 * Картинка со статистикой тренировок. Рисуется в браузере, на сервер ничего не отправляется.
 * Замеры тела в картинку не входят.
 */

const W = 1080;
const H = 1350;
const PAD = 84;
const FONT = '"Lato", "Segoe UI", system-ui, sans-serif';
const TOP = 3;

const num = (v) => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(v);

function bestLine(ex) {
  const b = ex.best;
  if (!b) return null;
  if (b.weight) return `${num(b.weight)} кг × ${b.reps}`;
  return b.totalReps ? `${num(b.totalReps)} ${plural(b.totalReps, "повтор", "повтора", "повторов")}` : null;
}

/** Сначала упражнения с весом (по расчётному максимуму), затем с весом тела. */
export function topExercises(exercises) {
  return [...exercises]
    .sort((a, b) => (b.best?.e1rm || 0) - (a.best?.e1rm || 0) || (b.best?.totalReps || 0) - (a.best?.totalReps || 0))
    .map((ex) => ({ name: ex.name, value: bestLine(ex) }))
    .filter((ex) => ex.value)
    .slice(0, TOP);
}

function statsOf(summary) {
  return [
    { value: num(summary.workouts), label: plural(summary.workouts, "тренировка", "тренировки", "тренировок") },
    {
      value: num(summary.recordsLast30),
      label: `${plural(summary.recordsLast30, "рекорд", "рекорда", "рекордов")} за 30 дней`,
    },
    { value: `${num(summary.volumeThisWeek)} кг`, label: "поднято за неделю" },
  ].filter((s, i) => i === 0 || !/^0( |$)/.test(s.value));
}

function fitText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

function draw({ name, stats, top }) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const css = getComputedStyle(document.documentElement);
  const color = (token, fallback) => css.getPropertyValue(token).trim() || fallback;
  const accent = color("--accent", "#b8f201");
  const text = color("--text", "#ffffff");
  const muted = color("--muted", "#a0a0a0");
  const font = (size, weight = 700) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
  };

  ctx.fillStyle = color("--bg", "#191919");
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";

  font(36);
  ctx.fillStyle = accent;
  ctx.fillText("Fitnes Guru", PAD, 128);
  if (name) {
    font(64);
    ctx.fillStyle = text;
    ctx.fillText(fitText(ctx, name, W - PAD * 2), PAD, 232);
  }

  // Главное число и остальные показатели.
  const [main, ...rest] = stats;
  let y = name ? 480 : 400;
  font(220, 900);
  ctx.fillStyle = accent;
  ctx.fillText(main.value, PAD - 8, y);
  y += 64;
  font(44, 400);
  ctx.fillStyle = muted;
  ctx.fillText(main.label, PAD, y);

  if (rest.length) {
    y += 130;
    const col = (W - PAD * 2) / 2;
    rest.forEach((s, i) => {
      font(68);
      ctx.fillStyle = text;
      ctx.fillText(fitText(ctx, s.value, col - 24), PAD + col * i, y);
      font(32, 400);
      ctx.fillStyle = muted;
      ctx.fillText(fitText(ctx, s.label, col - 24), PAD + col * i, y + 48);
    });
    y += 48;
  }

  if (top.length) {
    y += 90;
    font(32, 400);
    ctx.fillStyle = muted;
    ctx.fillText("Лучшие подходы", PAD, y);
    y += 24;
    for (const ex of top) {
      ctx.fillStyle = color("--border", "#3f3f3f");
      ctx.fillRect(PAD, y, W - PAD * 2, 2);
      y += 64;
      font(42);
      ctx.fillStyle = accent;
      const width = ctx.measureText(ex.value).width;
      ctx.fillText(ex.value, W - PAD - width, y);
      ctx.fillStyle = text;
      ctx.fillText(fitText(ctx, ex.name, W - PAD * 2 - width - 40), PAD, y);
      y += 30;
    }
  }
  return canvas;
}

function asText({ name, stats, top }) {
  return [
    name ? `${name}, Fitnes Guru` : "Fitnes Guru",
    ...stats.map((s) => `${s.value} ${s.label}`),
    ...(top.length ? ["", "Лучшие подходы", ...top.map((t) => `${t.name}: ${t.value}`)] : []),
  ].join("\n");
}

export default function ShareAchievements({ open, onClose, data, name }) {
  const { toast } = useUi();
  const [withName, setWithName] = useState(true);
  const [withTop, setWithTop] = useState(true);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");

  const allTop = useMemo(() => topExercises(data?.exercises || []), [data]);
  const content = useMemo(
    () => ({ name: withName ? name : "", stats: data ? statsOf(data.summary) : [], top: withTop ? allTop : [] }),
    [data, name, withName, withTop, allTop]
  );

  useEffect(() => {
    if (!open || !content.stats.length) return undefined;
    let cancelled = false;
    let url = "";
    (async () => {
      // Без загруженного шрифта canvas рисует запасным.
      await Promise.allSettled([400, 700, 900].map((w) => document.fonts?.load(`${w} 40px Lato`, "Аа")));
      if (cancelled) return;
      draw(content).toBlob((blob) => {
        if (cancelled || !blob) return;
        url = URL.createObjectURL(blob);
        setFile(new File([blob], "fitnes-guru.png", { type: "image/png" }));
        setPreview(url);
      }, "image/png");
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, content]);

  const canShareFile = Boolean(file && navigator.canShare?.({ files: [file] }));

  async function share() {
    try {
      await navigator.share({ files: [file] });
    } catch (err) {
      if (err?.name !== "AbortError") toast("Не удалось поделиться картинкой", { tone: "error" });
    }
  }

  function download() {
    const a = document.createElement("a");
    a.href = preview;
    a.download = file.name;
    a.click();
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(asText(content));
      toast("Текст скопирован");
    } catch {
      toast("Не удалось скопировать текст", { tone: "error" });
    }
  }

  // В приложении Android встроенный браузер не умеет сохранять файлы из страницы.
  const canDownload = !isNativeApp();

  const buttons = (
    <div className="share-card__buttons">
      {canShareFile ? (
        <Button variant="primary" block onClick={share}>
          Поделиться
        </Button>
      ) : null}
      {canDownload ? (
        <Button variant={canShareFile ? "secondary" : "primary"} block disabled={!file} onClick={download}>
          Скачать картинку
        </Button>
      ) : null}
      <Button variant="secondary" block onClick={copyText}>
        Скопировать текстом
      </Button>
    </div>
  );

  return (
    <Sheet open={open} onClose={onClose} title="Поделиться статистикой" footer={buttons}>
      <div className="share-card">
        {preview ? <img className="share-card__preview" src={preview} alt={asText(content)} width={W} height={H} /> : null}
        <div className="share-card__options">
          {name ? (
            <label className="mod-toggle">
              <input type="checkbox" checked={withName} onChange={(e) => setWithName(e.target.checked)} />
              <span>Имя</span>
            </label>
          ) : null}
          {allTop.length ? (
            <label className="mod-toggle">
              <input type="checkbox" checked={withTop} onChange={(e) => setWithTop(e.target.checked)} />
              <span>Лучшие подходы</span>
            </label>
          ) : null}
        </div>
      </div>
    </Sheet>
  );
}
