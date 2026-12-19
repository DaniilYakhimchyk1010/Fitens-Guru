const coachChatService = require("../services/coachChatService");
const path = require("path");
const { UPLOADS_ROOT, ensureLocal } = require("../utils/fileStorage");
const handle = require("../utils/handle");

async function checkCanWrite(req, _res, next) {
  await coachChatService.resolveWritablePair(req.user, req.query);
  next();
}

async function getMedia(req, res, next) {
  const file = await coachChatService.getMediaFile(req.user, req.params.id);
  await ensureLocal("chat", file);
  const headers = { "Cache-Control": "private, max-age=604800, immutable", "X-Content-Type-Options": "nosniff" };
  // sendFile сам отвечает на Range: без этого видео нельзя перематывать.
  res.sendFile(file, { root: path.join(UPLOADS_ROOT, "chat"), headers, cacheControl: false }, (error) => {
    if (!error) return;
    if (res.headersSent) res.destroy();
    else {
      res.removeHeader("Cache-Control");
      next(Object.assign(new Error("Файл не найден"), { statusCode: 404 }));
    }
  });
}

module.exports = {
  checkCanWrite,
  getMedia,
  getDialogs: handle((req) => coachChatService.listDialogs(req.user)),
  getUnread: handle((req) => coachChatService.getUnreadCount(req.user)),
  getMessages: handle((req) => coachChatService.listMessages(req.user, req.query)),
  postMessage: handle((req) => coachChatService.sendMessage(req.user, req.body || {}), 201),
  postMedia: handle((req) => coachChatService.sendMedia(req.user, req.query, req.body || {}, req.chatMedia), 201),
  postRead: handle((req) => coachChatService.markRead(req.user, req.body || {})),
};
