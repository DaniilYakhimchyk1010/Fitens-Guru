import { useState } from "react";
import { IconEye } from "../components/Icons";

/** Смена пароля. fullClass — класс для полей на всю ширину сетки. */
export default function PasswordFields({ form, fullClass = "" }) {
  const [visible, setVisible] = useState(false);
  const { user, draft, update, needsPassword } = form;
  const full = fullClass ? ` ${fullClass}` : "";
  const toggleLabel = visible ? "Скрыть пароль" : "Показать пароль";

  const newPasswordInput = (field) => (
    <div className="password-field">
      <input
        type={visible ? "text" : "password"}
        autoComplete="new-password"
        value={draft[field]}
        onChange={(e) => update({ [field]: e.target.value })}
      />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={toggleLabel}
        title={toggleLabel}
      >
        <IconEye />
      </button>
    </div>
  );

  return (
    <>
      <p className={`label settings-password-heading${full}`}>Смена пароля</p>
      <label className="form-field">
        <span>Новый пароль</span>
        {newPasswordInput("newPassword")}
      </label>
      <label className="form-field">
        <span>Повторите новый пароль</span>
        {newPasswordInput("confirmPassword")}
      </label>
      {needsPassword ? (
        <label className={`form-field${full}`}>
          <span>Текущий пароль</span>
          <input
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            value={draft.currentPassword}
            onChange={(e) => update({ currentPassword: e.target.value })}
          />
          <small className="muted">
            {user.hasGoogle
              ? "Нужен для смены почты или пароля. Если пароля нет, войдите через Google заново и сохраните в течение 10 минут."
              : "Нужен для смены почты или пароля."}
          </small>
        </label>
      ) : null}
    </>
  );
}
