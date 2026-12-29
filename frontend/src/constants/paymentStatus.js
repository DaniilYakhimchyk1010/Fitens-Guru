/** Статусы платежей: подпись и цвет метки. */
export const PAYMENT_STATUS = {
  paid: { label: "Оплачено", tone: "ok" },
  pending: { label: "Ожидает оплаты", tone: "warn" },
  failed: { label: "Платёж отклонён", tone: "danger" },
  canceled: { label: "Отменено", tone: "neutral" },
  expired: { label: "Просрочен", tone: "neutral" },
  refunded: { label: "Возврат", tone: "neutral" },
};
