const notificationsService = require("../services/notificationsService");

async function getNotifications(req, res, next) {
  try {
    const payload = await notificationsService.listForUser(req.user.id);
    res.json(payload);
  } catch (error) {
    next(error);
  }
}

async function patchNotificationsReadAll(req, res, next) {
  try {
    await notificationsService.markAllRead(req.user.id);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getNotifications,
  patchNotificationsReadAll,
};
