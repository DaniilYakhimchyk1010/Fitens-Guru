import { useState } from "react";
import AdminClientDetailModal from "../../components/AdminClientDetailModal";
import AdminCoachDetailModal from "../../components/AdminCoachDetailModal";
import AdminModerationHub from "../../components/AdminModerationHub";
import AdminUserDetailModal from "../../components/AdminUserDetailModal";
import { DataCard } from "../../components/Cards";
import ExerciseLibraryModal from "../../components/ExerciseLibraryModal";
import { IconDumbbell, IconHome, IconManage, IconNotes, IconProfile, IconSearch } from "../../components/Icons";
import { useAdminData } from "../../hooks/useAdminData";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import CabinetLayout from "../CabinetLayout";
import AdminOpsPanel from "./AdminOpsPanel";
import AdminProfile from "./AdminProfile";
import { userPhoto } from "./adminUsers";
import AdminUsersPanel from "./AdminUsersPanel";

const SECTIONS = [
  { id: "users", label: "Пользователи", icon: IconHome, tabIcon: "home" },
  { id: "moderation", label: "Модерация", icon: IconNotes, tabIcon: "notes" },
  { id: "ops", label: "Управление", icon: IconManage, tabIcon: "manage" },
  { id: "profile", label: "Профиль", icon: IconProfile, tabIcon: "profile" },
];

export default function AdminCabinet({ user, onUserChange, onLogout, error, setError }) {
  const isCompact = useCompactLayout();
  const data = useAdminData({ setError });
  const [tab, setTab] = useState("users");
  const [opsTab, setOpsTab] = useState("coaches");
  const [roleFilter, setRoleFilter] = useState("ALL");
  /** У «Пользователей» и «Управления» свои строки поиска. */
  const [queries, setQueries] = useState({ users: "", ops: "" });
  /** Открытая карточка: { type: "user" | "client" | "coach", id }. */
  const [details, setDetails] = useState(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const closeDetails = () => setDetails(null);

  function openUser(target) {
    setDetails({ type: "user", id: target.id });
    setError("");
  }

  function openCoach(coach) {
    setDetails({ type: "coach", id: coach.id });
    setError("");
  }

  const navItems = SECTIONS.map(({ id, label, icon }) => ({
    id,
    label,
    icon,
    active: tab === id,
    onClick: () => setTab(id),
  }));
  const library = { id: "library", label: "Библиотека упражнений", onClick: () => setLibraryOpen(true) };
  const work = navItems.slice(0, 3);
  const profile = navItems[3];

  const detailUser = details?.type === "user" ? data.users.find((item) => String(item.id) === String(details.id)) : null;
  const showSearch = tab === "users" || (tab === "ops" && opsTab === "users");

  return (
    <CabinetLayout
      user={user}
      variant="staff"
      title={SECTIONS.find((section) => section.id === tab).label}
      isCompact={isCompact}
      sidebar={[
        { heading: "Администрирование", items: work },
        { heading: "Инструменты", items: [{ ...library, icon: IconDumbbell, active: libraryOpen }] },
        { heading: "Аккаунт", items: [profile] },
      ]}
      drawer={[
        { heading: "Консоль", items: work },
        { heading: "Аккаунт", items: [profile, { ...library, icon: IconManage }] },
      ]}
      tabs={SECTIONS.map(({ id, label, tabIcon }) => ({ id, label, icon: tabIcon }))}
      activeTab={tab}
      onTabChange={setTab}
      onLogout={onLogout}
      error={error}
      setError={setError}
      modals={
        <>
          <ExerciseLibraryModal
            open={libraryOpen}
            onClose={() => setLibraryOpen(false)}
            exercises={data.exercises}
            onAfterSave={data.reload}
          />
          {details?.type === "coach" ? (
            <AdminCoachDetailModal
              open
              coachId={String(details.id)}
              draft={data.coachDraft(details.id)}
              saving={data.savingCoachId === String(details.id)}
              onDraftChange={(patch) => data.updateCoachDraft(details.id, patch)}
              onSaveProfile={() => data.saveCoach(details.id)}
              onClose={closeDetails}
              onCoachUpdated={(coach) => coach && data.applyCoach(coach)}
            />
          ) : null}
          {detailUser ? (
            <AdminUserDetailModal
              open
              user={detailUser}
              photoUrl={userPhoto(detailUser, data.coachById)}
              onClose={closeDetails}
              onOpenDetails={
                (detailUser.roles || []).includes("CLIENT")
                  ? () => setDetails({ type: "client", id: detailUser.id })
                  : null
              }
              onOpenCoachCard={(detailUser.roles || []).includes("COACH") ? () => openCoach(detailUser) : null}
            />
          ) : null}
          {details?.type === "client" ? (
            <AdminClientDetailModal open clientId={String(details.id)} onClose={closeDetails} />
          ) : null}
        </>
      }
    >
      {tab === "moderation" ? (
        <DataCard id="app-section-coach-moderation" title="Модерация">
          <AdminModerationHub />
        </DataCard>
      ) : null}
      {tab === "users" || tab === "ops" ? (
        <DataCard
          id="app-section-admin-users"
          className="admin-dashboard-card"
          title={tab === "ops" ? "Управление" : "Пользователи"}
          headerRight={
            showSearch ? (
              <div className="admin-console__search admin-console__search--header">
                <label className="admin-console__search-field">
                  <span className="visually-hidden">Поиск пользователей</span>
                  <input
                    type="search"
                    value={queries[tab]}
                    placeholder="Имя или почта"
                    onChange={(e) => setQueries({ ...queries, [tab]: e.target.value })}
                  />
                  <span className="admin-console__search-icon" aria-hidden="true">
                    <IconSearch size={18} />
                  </span>
                </label>
              </div>
            ) : null
          }
        >
          <div className={`admin-console admin-console--${tab}`}>
            {tab === "users" ? (
              <AdminUsersPanel
                data={data}
                currentUser={user}
                isCompact={isCompact}
                query={queries.users}
                roleFilter={roleFilter}
                onRoleFilterChange={setRoleFilter}
                onOpenUser={openUser}
                onOpenCoach={openCoach}
              />
            ) : (
              <AdminOpsPanel
                data={data}
                tab={opsTab}
                onTabChange={setOpsTab}
                query={queries.ops}
                onOpenUser={openUser}
                onOpenCoach={openCoach}
                onOpenLibrary={() => setLibraryOpen(true)}
              />
            )}
          </div>
        </DataCard>
      ) : null}
      {tab === "profile" ? (
        <DataCard id="app-section-client-workspace" title="Профиль">
          <div id="app-section-profile" className="profile-section profile-section--stack">
            <AdminProfile user={user} onUserChange={onUserChange} setError={setError} onLogout={onLogout} />
          </div>
        </DataCard>
      ) : null}
    </CabinetLayout>
  );
}
