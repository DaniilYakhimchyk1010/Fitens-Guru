const notificationsService = require("../services/notificationsService");
const pushService = require("../services/pushService");
const handle = require("../utils/handle");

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
  getPushKey: handle(() => ({ publicKey: pushService.getPublicKey() })),
  postPushSubscription: handle((req) => pushService.subscribe(req.user.id, req.body)),
  deletePushSubscription: handle((req) => pushService.unsubscribe(req.user.id, req.body)),
};
