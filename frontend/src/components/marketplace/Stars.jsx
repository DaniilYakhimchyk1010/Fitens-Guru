/** Звёзды рейтинга: только для показа. Число всегда рядом текстом (цвет — не единственный носитель смысла). */
function Star({ fill, size }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={`mk-star mk-star--${fill}`}>
      <defs>
        <linearGradient id="mk-star-half">
          <stop offset="50%" stopColor="currentColor" />
          <stop offset="50%" stopColor="transparent" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"
        fill={fill === "full" ? "currentColor" : fill === "half" ? "url(#mk-star-half)" : "none"}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Stars({ value = 0, size = 16 }) {
  const stars = [1, 2, 3, 4, 5].map((i) => {
    if (value >= i - 0.25) return "full";
    if (value >= i - 0.75) return "half";
    return "empty";
  });
  return (
    <span className="mk-stars" aria-hidden="true">
      {stars.map((fill, i) => (
        <Star key={i} fill={fill} size={size} />
      ))}
    </span>
  );
}

/** Выбор оценки 1–5: radiogroup с клавиатурой (стрелки), каждая звезда подписана. */
export function StarsInput({ value, onChange, size = 32, invalid = false }) {
  const labels = ["Плохо", "Ниже ожиданий", "Нормально", "Хорошо", "Отлично"];
  return (
    <div className={`mk-stars-input${invalid ? " is-invalid" : ""}`} role="radiogroup" aria-label="Оценка тренера">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} из 5 — ${labels[n - 1]}`}
          tabIndex={value === n || (!value && n === 1) ? 0 : -1}
          className="ui-raw mk-stars-input__star"
          onClick={() => onChange(n)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowUp") {
              e.preventDefault();
              onChange(Math.min(5, (value || 0) + 1));
            }
            if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
              e.preventDefault();
              onChange(Math.max(1, (value || 2) - 1));
            }
          }}
        >
          <Star fill={value >= n ? "full" : "empty"} size={size} />
        </button>
      ))}
      <span className="mk-stars-input__label" aria-hidden="true">
        {value ? labels[value - 1] : "Выберите оценку"}
      </span>
    </div>
  );
}
