import { useEffect, useState } from "react";
import { api } from "../api/client";
import BrandMark from "../components/BrandMark";
import { IconEye } from "../components/Icons";
import Landing from "../components/Landing";

const EMPTY_FORM = { email: "", password: "", firstName: "", lastName: "", accountType: "client" };

/** Публичные страницы без входа: «/» — лендинг, «/login» и «/register» — формы. */
function readRoute() {
  const path = window.location.pathname;
  if (path.startsWith("/register")) return "register";
  if (path.startsWith("/login")) return "login";
  return "landing";
}

/** Всё, что видит гость: лендинг, вход и регистрация. */
export default function AuthPage({ error, setError, googleOAuthEnabled, onLogin }) {
  const [route, setRoute] = useState(readRoute);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const isRegister = route === "register";
  const updateForm = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  // Кнопка «Назад» в браузере: лендинг ↔ вход ↔ регистрация.
  useEffect(() => {
    const onPopState = () => setRoute(readRoute());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Переход между лендингом и формами — с записью в историю браузера.
  function openRoute(nextRoute, accountType) {
    setError("");
    if (accountType) updateForm({ accountType });
    setRoute(nextRoute);
    const url = nextRoute === "landing" ? "/" : `/${nextRoute}`;
    if (window.location.pathname !== url) window.history.pushState(null, "", url);
    window.scrollTo(0, 0);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      setError("");
      const { email, password } = form;
      const result = isRegister ? await api.register(form) : await api.login({ email, password });
      onLogin(result.user);
    } catch (err) {
      setError(err.message);
    }
  }

  if (route === "landing") {
    return (
      <Landing
        onRegister={(accountType) => openRoute("register", accountType)}
        onLogin={() => openRoute("login")}
      />
    );
  }

  return (
    <div className="app app--auth">
      <a className="skip-link" href="#main-content">
        Перейти к содержимому
      </a>
      <main className="app-main app-main--narrow" id="main-content">
        <a
          href="/"
          className="auth-home-link"
          aria-label="О приложении Fitnes Guru"
          onClick={(e) => {
            e.preventDefault();
            openRoute("landing");
          }}
        >
          <BrandMark size="hero" showText={false} />
        </a>
        <div className="auth-shell">
          {isRegister ? (
            <>
              <h2>Создать аккаунт</h2>
              <div className="segmented-tabs account-type-switch" role="radiogroup" aria-label="Тип аккаунта">
                {[
                  { id: "client", label: "Я клиент" },
                  { id: "coach", label: "Я тренер" },
                ].map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={form.accountType === option.id}
                    className={`segmented-tab agg-seg${form.accountType === option.id ? " is-active" : ""}`}
                    onClick={() => updateForm({ accountType: option.id })}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </>
          ) : null}
          {error ? (
            <div className="error-box auth-error" role="alert">
              {error}
            </div>
          ) : null}
          <form className="form" onSubmit={handleSubmit} noValidate={false}>
            <label className="form-field">
              <span>Электронная почта</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                inputMode="email"
                value={form.email}
                onChange={(e) => updateForm({ email: e.target.value })}
              />
            </label>
            <label className="form-field">
              <span>Пароль</span>
              <div className="password-field">
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => updateForm({ password: e.target.value })}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prevState) => !prevState)}
                  aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
                  title={showPassword ? "Скрыть пароль" : "Показать пароль"}
                >
                  <IconEye />
                </button>
              </div>
            </label>
            {isRegister ? (
              <>
                <label className="form-field">
                  <span>Имя</span>
                  <input
                    name="firstName"
                    autoComplete="given-name"
                    required
                    value={form.firstName}
                    onChange={(e) => updateForm({ firstName: e.target.value })}
                  />
                </label>
                <label className="form-field">
                  <span>Фамилия</span>
                  <input
                    name="lastName"
                    autoComplete="family-name"
                    required
                    value={form.lastName}
                    onChange={(e) => updateForm({ lastName: e.target.value })}
                  />
                </label>
              </>
            ) : null}
            <div className="auth-actions">
              <button type="submit">
                {isRegister ? "Зарегистрироваться" : "Войти"}
              </button>
              {googleOAuthEnabled ? (
                <>
                  <p className="muted auth-divider">или</p>
                  <a className="google-oauth-btn" href={api.googleOAuthStartUrl()}>
                    Войти через Google
                  </a>
                </>
              ) : null}
            </div>
          </form>
          <button
            type="button"
            className="link-btn auth-switch"
            onClick={() => openRoute(isRegister ? "login" : "register")}
          >
            {isRegister
              ? "Уже есть аккаунт? Войти"
              : "Нет аккаунта? Зарегистрироваться"}
          </button>
        </div>
      </main>
    </div>
  );
}
