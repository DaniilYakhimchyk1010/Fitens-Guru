import {
  IconChat,
  IconGoal,
  IconHome,
  IconIdCard,
  IconManage,
  IconNotes,
  IconProfile,
  IconSettings,
} from "../../components/Icons";

/** Меню тренера. Открытый клиент (workspace) относится к разделу «Клиенты». */
export function coachNav({ tab, openTab, requestCount, chatUnread, settingsOpen, openSettings }) {
  const activeTab = tab === "workspace" ? "clients" : tab;
  const item = (id, label, icon, badge) => ({
    id,
    label,
    icon,
    badge,
    active: activeTab === id,
    onClick: () => openTab(id),
  });
  const chat = item("chat", "Чат", IconChat, chatUnread);
  const notes = item("notes", "Заметки", IconNotes);
  const profile = item("profile", "Профиль", IconProfile);
  const settings = { id: "settings", label: "Настройки", onClick: openSettings };

  return {
    activeTab,
    sidebar: [
      {
        heading: "Работа",
        items: [
          item("clients", "Клиенты", IconHome, requestCount),
          chat,
          notes,
          item("card", "Карточка и тарифы", IconIdCard),
        ],
      },
      { heading: "Аккаунт", items: [profile, { ...settings, icon: IconSettings, active: settingsOpen }] },
    ],
    drawer: [
      {
        heading: "Работа",
        items: [item("clients", "Клиенты", IconHome), chat, notes, item("card", "Карточка тренера", IconGoal)],
      },
      { heading: "Аккаунт", items: [profile, { ...settings, icon: IconManage }] },
    ],
    tabs: [
      { id: "clients", label: "Клиенты", icon: "home", badge: requestCount },
      { id: "chat", label: "Чат", icon: "chat", badge: chatUnread },
      { id: "notes", label: "Заметки", icon: "notes" },
      { id: "card", label: "Карточка", icon: "card" },
      { id: "profile", label: "Профиль", icon: "profile" },
    ],
  };
}
