/** Статусы модерации карточки тренера: подпись и CSS-модификатор бейджа. */
export const MODERATION_STATUS = {
  draft: { label: "Черновик", tone: "neutral" },
  pending: { label: "На проверке", tone: "warn" },
  approved: { label: "Одобрена", tone: "ok" },
  rejected: { label: "Отклонена", tone: "danger" },
  blocked: { label: "Заблокирована", tone: "danger" },
};

export const WORK_FORMAT_LABELS = {
  online: "Онлайн",
  offline: "Офлайн",
  hybrid: "Онлайн и офлайн",
};

export function ModerationBadge({ status }) {
  const meta = MODERATION_STATUS[status] || { label: status, tone: "neutral" };
  return <span className={`moderation-badge moderation-badge--${meta.tone}`}>{meta.label}</span>;
}

export function formatDateTimeRu(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("ru-RU", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}
