const { prisma, toId, toPgRow } = require("../db/prisma");

/** Оплаты клиента тренерам (тарифы тренеров) — для карточки клиента у администратора. */
async function listPaymentsByUserId(userId) {
  const payments = await prisma.payments.findMany({
    where: { user_id: toId(userId), kind: "coach_offer" },
    select: {
      id: true,
      user_id: true,
      amount_cents: true,
      currency: true,
      product_code: true,
      product_name: true,
      status: true,
      created_at: true,
      updated_at: true,
    },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: 50,
  });
  return payments.map((row) => toPgRow(row));
}

module.exports = { listPaymentsByUserId };
