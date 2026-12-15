import { cloneElement, isValidElement, useId } from "react";

/**
 * Поле с подписью (DESIGN_RULES.md, 7.2). Внешний вид поля — styles/fields.css.
 *
 *   <Field label="Город" hint="Например, Минск" error={errors.city}>
 *     <input value={city} onChange={…} />
 *   </Field>
 *
 * Подпись всегда над полем; обязательные и необязательные поля не помечаем;
 * счётчик символов — справа от подписи, только при maxLength; ошибка заменяет подсказку
 * и связывается с полем через aria-describedby / aria-invalid.
 */
export default function Field({ label, hint, error, value, maxLength, className, children }) {
  const id = useId();
  const messageId = `${id}-msg`;
  const length = typeof value === "string" ? value.length : null;
  const showCounter = maxLength && length != null;
  const near = showCounter && length >= maxLength * 0.9;
  const control = isValidElement(children)
    ? cloneElement(children, {
        id: children.props.id || id,
        "aria-invalid": error ? "true" : undefined,
        "aria-describedby": error || hint ? messageId : undefined,
        maxLength: children.props.maxLength ?? maxLength,
      })
    : children;
  return (
    <div className={["form-field", className].filter(Boolean).join(" ")}>
      <label className="form-field__label" htmlFor={children?.props?.id || id}>
        <span>{label}</span>
        {showCounter ? (
          <span className={`form-field__counter${near ? " is-near-limit" : ""}`}>
            {length}/{maxLength}
          </span>
        ) : null}
      </label>
      {control}
      {error ? (
        <p className="form-field__error" id={messageId} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="form-field__hint" id={messageId}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
