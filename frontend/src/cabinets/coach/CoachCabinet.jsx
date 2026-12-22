import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { DataCard } from "../../components/Cards";
import ChatHub from "../../components/chat/ChatHub";
import CoachNotesHub from "../../components/CoachNotesHub";
import CoachRequestsPanel from "../../components/marketplace/CoachRequestsPanel";
import { useChatUnread } from "../../hooks/useChatUnread";
import { useCoachClients } from "../../hooks/useCoachClients";
import { useCoachProfile } from "../../hooks/useCoachProfile";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import { useWorkoutCalendar } from "../../hooks/useWorkoutCalendar";
import { formatFullName, profileInitials } from "../../utils/userFormat";
import CabinetLayout from "../CabinetLayout";
import SettingsModal from "../SettingsModal";
import TodoInstructionSheet from "../TodoInstructionSheet";
import CoachCardSection from "./CoachCardSection";
import CoachClientList from "./CoachClientList";
import CoachClientMetrics from "./CoachClientMetrics";
import CoachClientWorkspace from "./CoachClientWorkspace";
import { coachNav } from "./coachNav";
import CoachProfileForm from "./CoachProfileForm";
import CoachWorkoutBoard, { NO_FILTERS } from "./CoachWorkoutBoard";

const TITLES = { clients: "Клиенты", chat: "Чат", notes: "Заметки", card: "Карточка тренера", profile: "Профиль" };

export default function CoachCabinet({ user, onUserChange, onLogout, error, setError, openNotes }) {
  const isCompact = useCompactLayout();
  const data = useCoachClients({ setError });
  const profile = useCoachProfile({ user, onUserChange, setError });
  const chat = useChatUnread();
  const calendar = useWorkoutCalendar(data.todos, data.trainingDays);

  /** clients — список, workspace — открытый клиент; на десктопе они рядом. */
  const [tab, setTab] = useState(openNotes ? "notes" : "clients");
  const [clientTab, setClientTab] = useState("client");
  const [cardView, setCardView] = useState("card");
  const [todoFilters, setTodoFilters] = useState(NO_FILTERS);
  /** Сколько новых заявок из каталога ждут ответа (бейдж в меню). */
  const [requestCount, setRequestCount] = useState(0);
  const [chatPeerId, setChatPeerId] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [instructionTodoId, setInstructionTodoId] = useState("");
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const closeInstruction = useCallback(() => setInstructionTodoId(""), []);
  const clearChatPeer = useCallback(() => setChatPeerId(null), []);

  // Тренер без одобренной карточки начинает с неё: это его следующий шаг.
  useEffect(() => {
    let cancelled = false;
    api
      .getMyCoachCard()
      .then((card) => {
        if (!cancelled && card?.moderation?.status !== "approved") setTab("card");
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, []);

  const onClients = tab === "clients" || tab === "workspace";
  const showList = !isCompact || tab === "clients";
  const showWorkspace = isCompact ? tab === "workspace" : Boolean(data.selectedId);
  const clientIsOpen = onClients && showWorkspace && Boolean(data.selectedId);

  function openTab(nextTab) {
    setTab(nextTab);
    // На узком экране список и клиент не рядом — сбрасываем выбор.
    if (nextTab === "clients" && isCompact) data.closeClient();
  }

  function backToList() {
    data.closeClient();
    setTab("clients");
  }

  async function toggleClient(clientId) {
    if (data.selectedId === String(clientId)) {
      backToList();
      return;
    }
    await data.openClient(clientId);
    setClientTab("client");
    setTab("workspace");
  }

  const nav = coachNav({
    tab,
    openTab,
    requestCount,
    chatUnread: chat.unread,
    settingsOpen,
    openSettings: () => {
      setSettingsOpen(true);
      setError("");
    },
  });

  return (
    <CabinetLayout
      user={user}
      variant="staff"
      title={tab === "workspace" ? formatFullName(data.selected) || data.selected?.email || "Клиент" : TITLES[tab]}
      isCompact={isCompact}
      sidebar={nav.sidebar}
      drawer={nav.drawer}
      tabs={nav.tabs}
      activeTab={nav.activeTab}
      onTabChange={openTab}
      onBack={tab === "workspace" && data.selectedId ? backToList : undefined}
      onLogout={onLogout}
      error={error}
      setError={setError}
      modals={
        <>
          {settingsOpen ? (
            <SettingsModal user={user} onUserChange={onUserChange} setError={setError} onClose={closeSettings} />
          ) : null}
          <TodoInstructionSheet
            key={instructionTodoId}
            todos={data.todos}
            todoId={instructionTodoId}
            onClose={closeInstruction}
          />
        </>
      }
    >
      {tab === "card" ? <CoachCardSection view={cardView} onViewChange={setCardView} /> : null}
      {tab === "chat" ? (
        <section id="app-section-chat" aria-label="Чат">
          <ChatHub
            side="coach"
            currentUserId={user.id}
            openPeerId={chatPeerId}
            onPeerOpened={clearChatPeer}
            onUnreadChange={chat.setUnread}
          />
        </section>
      ) : null}
      {tab === "clients" || (tab === "workspace" && !isCompact) ? (
        <CoachRequestsPanel onChanged={data.reloadClients} onCountChange={setRequestCount} />
      ) : null}

      {onClients ? (
        <DataCard id="app-section-client-workspace" title="Мои клиенты">
          <div
            className={[
              "coach-layout",
              isCompact ? "coach-layout--compact-tabs" : "",
              showList && showWorkspace ? "" : "coach-layout--single",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {showList ? (
              <div className="coach-left-pane">
                <div className="list-wrap coach-clients-panel">
                  <CoachClientList clients={data.clients} selectedId={data.selectedId} onToggle={toggleClient} />
                </div>
              </div>
            ) : null}
            {showWorkspace ? (
              <div className="coach-right-pane">
                {data.selectedId ? (
                  <CoachClientWorkspace
                    data={data}
                    calendar={calendar}
                    tab={clientTab}
                    onTabChange={setClientTab}
                    onBack={backToList}
                    onOpenChat={() => {
                      setChatPeerId(data.selectedId);
                      setTab("chat");
                    }}
                  />
                ) : (
                  <p className="muted">Выберите клиента в разделе «Клиенты».</p>
                )}
              </div>
            ) : null}
          </div>
          {clientIsOpen && clientTab === "metrics" ? <CoachClientMetrics metrics={data.metrics} /> : null}
          {clientIsOpen && (clientTab === "client" || clientTab === "schedule") ? (
            <CoachWorkoutBoard
              calendar={calendar}
              filters={todoFilters}
              onFiltersChange={setTodoFilters}
              comments={data.comments}
              onCommentChange={data.setComment}
              onSaveComment={data.saveComment}
              onDeleteTodo={data.deleteTodo}
              onOpenInstruction={(todoId) => setInstructionTodoId(String(todoId))}
            />
          ) : null}
        </DataCard>
      ) : null}
      {tab === "notes" ? (
        <DataCard id="app-section-client-workspace" title="Заметки">
          <CoachNotesHub />
        </DataCard>
      ) : null}
      {tab === "profile" ? (
        <DataCard id="app-section-client-workspace" title="Профиль">
          <CoachProfileForm
            profile={profile.profile}
            draft={profile.draft}
            initials={profileInitials(user)}
            saving={profile.saving}
            onDraftChange={profile.updateDraft}
            onSave={profile.save}
            onLogout={onLogout}
          />
        </DataCard>
      ) : null}
    </CabinetLayout>
  );
}
