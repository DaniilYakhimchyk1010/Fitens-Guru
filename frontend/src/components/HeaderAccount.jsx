import { IconLogout } from "./Icons";
import { Avatar } from "./ui";

/** Аккаунт в правом верхнем углу десктопа: аватар, имя, роль и «Выйти». */
export default function HeaderAccount({ name, roleLabel, photoUrl = null, onLogout }) {
  return (
    <div className="fg-account">
      <Avatar src={photoUrl} name={name} size={36} />
      <span className="fg-account__user">
        <span className="fg-account__name" title={name}>{name}</span>
        <span className="fg-account__role">{roleLabel}</span>
      </span>
      <button type="button" className="ui-raw fg-account__logout" onClick={onLogout} aria-label="Выйти из аккаунта" title="Выйти">
        <IconLogout size={20} />
      </button>
    </div>
  );
}
