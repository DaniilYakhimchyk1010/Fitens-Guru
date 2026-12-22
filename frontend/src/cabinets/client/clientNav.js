import {
  IconCalendar,
  IconChat,
  IconGoal,
  IconHome,
  IconManage,
  IconProfile,
  IconSearch,
  IconSettings,
  IconStats,
} from "../../components/Icons";

export const CLIENT_TITLES = {
  workouts: "Главная",
  calendar: "Активность",
  progress: "Прогресс",
  nutrition: "Питание",
  chat: "Чат",
  coaches: "Тренеры",
  profile: "Профиль",
};

/** Меню клиента. Питание и чат видны, если их открывает тариф тренера. */
export function clientNav({ tab, openTab, hasNutrition, hasChat, chatUnread, settingsOpen, openSettings }) {
  const item = (id, icon, label = CLIENT_TITLES[id]) => ({
    id,
    label,
    icon,
    active: tab === id,
    onClick: () => openTab(id),
  });
  const training = [
    item("workouts", IconHome),
    item("calendar", IconCalendar),
    item("progress", IconStats),
    ...(hasNutrition ? [item("nutrition", IconGoal)] : []),
  ];
  const chat = hasChat ? [{ ...item("chat", IconChat), badge: chatUnread }] : [];
  const settings = { id: "settings", label: "Настройки", onClick: openSettings };

  return {
    sidebar: [
      { heading: "Тренировки", items: training },
      { heading: "Тренеры", items: [...chat, item("coaches", IconSearch, "Каталог тренеров")] },
      {
        heading: "Аккаунт",
        items: [item("profile", IconProfile), { ...settings, icon: IconSettings, active: settingsOpen }],
      },
    ],
    drawer: [
      { heading: "Тренировки", items: [...training, ...chat, item("coaches", IconSearch)] },
      { heading: "Аккаунт", items: [item("profile", IconProfile), { ...settings, icon: IconManage }] },
    ],
    tabs: [
      { id: "workouts", label: "Главная", icon: "home" },
      { id: "calendar", label: "Активность", icon: "calendar" },
      { id: "progress", label: "Прогресс", icon: "stats" },
      ...(hasChat ? [{ id: "chat", label: "Чат", icon: "chat", badge: chatUnread }] : []),
      { id: "coaches", label: "Тренеры", icon: "search" },
    ],
  };
}
