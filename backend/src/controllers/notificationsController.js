const notificationsService = require("../services/notificationsService");

async function getNotifications(req, res) {
  const payload = await notificationsService.listForUser(req.user.id);
  res.json(payload);
}

async function patchNotificationsReadAll(req, res) {
  await notificationsService.markAllRead(req.user.id);
  res.json({ ok: true });
}

module.exports = {
  getNotifications,
  patchNotificationsReadAll,
};
