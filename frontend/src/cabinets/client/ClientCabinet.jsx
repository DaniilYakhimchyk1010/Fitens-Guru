import { useCallback, useState } from "react";
import { api } from "../../api/client";
import { DataCard } from "../../components/Cards";
import ChatHub from "../../components/chat/ChatHub";
import ClientWorkoutHub from "../../components/ClientWorkoutHub";
import CoachCatalogHub from "../../components/marketplace/CoachCatalogHub";
import NutritionHub from "../../components/nutrition/NutritionHub";
import ProgressHub from "../../components/ProgressHub";
import TrainingScheduleSection from "../../components/TrainingScheduleSection";
import { useChatUnread } from "../../hooks/useChatUnread";
import { useClientData } from "../../hooks/useClientData";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import { useWorkoutCalendar } from "../../hooks/useWorkoutCalendar";
import { dayTitle } from "../../utils/dateLabel";
import { profileInitials, shortName } from "../../utils/userFormat";
import {
  clientCanCompleteTodoOnDate,
  isLocalCalendarDateAfterToday,
  localIsoDate,
  todoIsCompletedOnCalendarDate,
  todoShowsOnWorkoutCalendar,
} from "../../utils/workoutCalendar";
import CabinetLayout from "../CabinetLayout";
import SettingsModal from "../SettingsModal";
import TodoInstructionSheet from "../TodoInstructionSheet";
import ClientActivityPage from "./ClientActivityPage";
import { CLIENT_TITLES, clientNav } from "./clientNav";
import ClientProfileForm from "./ClientProfileForm";

export default function ClientCabinet({ user, onUserChange, onLogout, error, setError }) {
  const isCompact = useCompactLayout();
  const data = useClientData({ onUserChange, setError });
  const chat = useChatUnread();
  const calendar = useWorkoutCalendar(data.todos, data.trainingDays);
  const { selectedDate, selectedTodos } = calendar;

  const [tab, setTab] = useState("workouts");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [instructionTodoId, setInstructionTodoId] = useState("");
  /** Незаконченные подходы: не пропадают при переходе в другой раздел. */
  const [todoDrafts, setTodoDrafts] = useState({});
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const closeInstruction = useCallback(() => setInstructionTodoId(""), []);

  // Прежняя переписка остаётся доступной и после завершения сотрудничества.
  const hasChat = data.access.chat || chat.hasMessages;
  const onChat = hasChat && tab === "chat";
  const nav = clientNav({
    tab,
    openTab: setTab,
    hasNutrition: data.access.nutrition,
    hasChat,
    chatUnread: chat.unread,
    settingsOpen,
    openSettings: () => {
      setSettingsOpen(true);
      setError("");
    },
  });

  // Невыполненное в прошлые дни предлагаем только сегодня и отдельно от плана дня.
  const today = new Date();
  const missedTodos =
    localIsoDate(selectedDate) === localIsoDate(today)
      ? data.todos.filter(
          (todo) =>
            !selectedTodos.includes(todo) &&
            todoShowsOnWorkoutCalendar(todo, today, calendar.activeWeekdays, true)
        )
      : [];

  // Ближайшая тренировка после выбранного дня (смотрим на две недели вперёд).
  let nextWorkoutTitle = "";
  for (let i = 1; i <= 14 && !nextWorkoutTitle; i += 1) {
    const date = new Date(selectedDate);
    date.setDate(date.getDate() + i);
    if (calendar.dayHasWorkout(date)) nextWorkoutTitle = dayTitle(date).toLowerCase();
  }

  /** result — что записать (из экрана тренировки). Вернёт true, если сохранено. */
  async function completeTodo(todoId, result) {
    const todo = data.todos.find((item) => String(item.id) === String(todoId));
    if (!clientCanCompleteTodoOnDate(todo, selectedDate)) {
      setError(
        isLocalCalendarDateAfterToday(selectedDate)
          ? "Тренировку нельзя отметить заранее. Выберите сегодня или прошедший день."
          : "Упражнение назначено на другой день."
      );
      return false;
    }
    try {
      setError("");
      await api.completeWorkoutTodo(todoId, {
        isCompleted: true,
        sessionDate: localIsoDate(selectedDate),
        ...result,
      });
      setTodoDrafts((drafts) => ({ ...drafts, [todoId]: undefined }));
      await data.reload();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    }
  }

  return (
    <CabinetLayout
      user={user}
      variant="client"
      title={CLIENT_TITLES[tab]}
      isCompact={isCompact}
      sidebar={nav.sidebar}
      drawer={nav.drawer}
      tabs={nav.tabs}
      activeTab={tab}
      onTabChange={setTab}
      onLogout={onLogout}
      error={error}
      setError={setError}
      modals={
        <>
          {settingsOpen ? (
            <SettingsModal
              user={user}
              onUserChange={onUserChange}
              setError={setError}
              onClose={closeSettings}
              onSaved={data.reload}
            />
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
      {onChat ? (
        <section id="app-section-chat" aria-label="Чат">
          <ChatHub side="client" currentUserId={user.id} onUnreadChange={chat.setUnread} />
        </section>
      ) : null}
      {tab === "coaches" ? (
        <CoachCatalogHub
          onEngagementChanged={() => {
            data.reloadAccess();
            data.reload();
          }}
        />
      ) : null}
      {!onChat && tab !== "coaches" ? (
        <DataCard id="app-section-client-workspace" className="client-workspace-card" title={CLIENT_TITLES[tab]}>
          {tab === "workouts" ? (
            <ClientWorkoutHub
              weekDates={calendar.weekDates}
              selectedCalendarDate={selectedDate}
              isDayDone={calendar.dayIsDone}
              selectedDay={localIsoDate(selectedDate)}
              isDayPlanned={calendar.dayHasWorkout}
              nextWorkoutTitle={nextWorkoutTitle}
              hasCoach={data.access.coach}
              onSelectDate={calendar.selectDate}
              onGoToday={calendar.goToToday}
              todos={selectedTodos}
              missedTodos={missedTodos}
              allTodos={data.todos}
              isFutureDate={isLocalCalendarDateAfterToday(selectedDate)}
              todoDrafts={todoDrafts}
              onTodoDraftChange={(todoId, patch) =>
                setTodoDrafts((drafts) => ({ ...drafts, [todoId]: { ...drafts[todoId], ...patch } }))
              }
              onCompleteTodo={completeTodo}
              canCompleteTodo={(todo) => clientCanCompleteTodoOnDate(todo, selectedDate)}
              isTodoDone={(todo) => todoIsCompletedOnCalendarDate(todo, selectedDate)}
              onOpenInstruction={(todo) => setInstructionTodoId(String(todo.id))}
              exercises={data.exercises}
              canSelfPlan={data.access.selfPlan}
              onPlanChanged={data.reload}
            />
          ) : null}
          {tab === "calendar" ? (
            <ClientActivityPage
              calendar={calendar}
              nextWorkoutTitle={nextWorkoutTitle}
              onOpenWorkout={() => setTab("workouts")}
            />
          ) : null}
          {tab === "progress" ? (
            <div className="client-progress-page" id="app-section-client-progress-tab">
              <ProgressHub metrics={data.metrics} onMetricAdded={data.reload} shareName={shortName(user)} />
            </div>
          ) : null}
          {tab === "nutrition" && data.access.nutrition ? <NutritionHub /> : null}
          {tab === "profile" ? (
            <div id="app-section-profile" className="profile-section profile-section--stack">
              <ClientProfileForm
                profile={data.profile}
                draft={data.profileDraft}
                initials={profileInitials(user)}
                saving={data.profileSaving}
                onDraftChange={data.updateProfileDraft}
                onSave={data.saveProfile}
              />
              <TrainingScheduleSection
                trainingDays={data.trainingDays}
                onAdd={async (code) => {
                  await api.createTrainingDay(code);
                  await data.reload();
                }}
                onRemove={async (id) => {
                  await api.deleteTrainingDay(id);
                  await data.reload();
                }}
              />
              <button type="button" className="btn btn--secondary client-profile__logout" onClick={onLogout}>
                Выйти из аккаунта
              </button>
            </div>
          ) : null}
        </DataCard>
      ) : null}
    </CabinetLayout>
  );
}
