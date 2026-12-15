import { forwardRef } from "react";

/**
 * Кнопка (DESIGN_RULES.md, 7.1).
 * variant: primary — одно главное действие экрана; secondary — альтернатива;
 * danger — необратимое; text — ссылка-кнопка; icon — только иконка (нужен aria-label).
 * loading: блокирует кнопку и показывает текст процесса (loadingText), повторное нажатие не уходит.
 */
const Button = forwardRef(function Button(
  {
    variant = "secondary",
    size = "md",
    block = false,
    muted = false,
    loading = false,
    loadingText,
    type = "button",
    disabled,
    className,
    children,
    ...rest
  },
  ref
) {
  if (import.meta.env.DEV && variant === "icon" && !rest["aria-label"]) {
    console.warn("Button variant=icon: добавьте aria-label");
  }
  const classes = [
    "btn",
    `btn--${variant}`,
    size === "sm" ? "btn--sm" : null,
    block ? "btn--block" : null,
    muted ? "btn--muted" : null,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      ref={ref}
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="btn__spinner" aria-hidden="true" /> : null}
      {loading && loadingText ? loadingText : children}
    </button>
  );
});

export default Button;
