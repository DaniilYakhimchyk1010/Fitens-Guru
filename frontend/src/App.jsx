import AdminCabinet from "./cabinets/admin/AdminCabinet";
import AuthPage from "./cabinets/AuthPage";
import ClientCabinet from "./cabinets/client/ClientCabinet";
import CoachCabinet from "./cabinets/coach/CoachCabinet";
import BrandMark from "./components/BrandMark";
import { useSession } from "./hooks/useSession";

/** Гость видит лендинг и вход, вошедший — кабинет своей роли. */
export default function App() {
  const session = useSession();
  const { currentUser, error, setError } = session;

  if (session.authLoading) return <AuthLoading />;
  if (!currentUser) {
    return (
      <AuthPage
        error={error}
        setError={setError}
        googleOAuthEnabled={session.googleOAuthEnabled}
        onLogin={session.setCurrentUser}
      />
    );
  }

  // key: другой пользователь — новый кабинет, без данных предыдущего.
  const key = currentUser.id;
  const props = {
    user: currentUser,
    onUserChange: session.setCurrentUser,
    onLogout: session.logout,
    error,
    setError,
  };
  if (currentUser.roles.includes("ADMIN")) return <AdminCabinet key={key} {...props} />;
  if (currentUser.roles.includes("COACH")) {
    return <CoachCabinet key={key} {...props} openNotes={session.returnedFromCalendar} />;
  }
  return <ClientCabinet key={key} {...props} />;
}

function AuthLoading() {
  return (
    <div className="app app--auth">
      <a className="skip-link" href="#main-content">
        Перейти к содержимому
      </a>
      <main className="app-main app-main--narrow" id="main-content">
        <BrandMark size="hero" showText={false} />
        <div className="auth-shell" role="status" aria-live="polite">
          <p className="auth-loading">
            <span className="auth-loading__spinner" aria-hidden="true" />
            Загрузка…
          </p>
        </div>
      </main>
    </div>
  );
}
