const coachChatService = require("../services/coachChatService");
const { uploadsDir } = require("../middlewares/uploadChatMedia");
const { ensureLocal } = require("../utils/fileStorage");

const handle = (fn, status = 200) => async (req, res, next) => {
  try {
    res.status(status).json(await fn(req));
  } catch (error) {
    next(error);
  }
};

async function checkCanWrite(req, _res, next) {
  try {
    await coachChatService.resolveWritablePair(req.user, req.query);
    next();
  } catch (error) {
    next(error);
  }
}

async function getMedia(req, res, next) {
  try {
    const file = await coachChatService.getMediaFile(req.user, req.params.id);
    await ensureLocal("chat", file);
    const headers = { "Cache-Control": "private, max-age=604800, immutable", "X-Content-Type-Options": "nosniff" };
    // sendFile сам отвечает на Range: без этого видео нельзя перематывать.
    res.sendFile(file, { root: uploadsDir, headers, cacheControl: false }, (error) => {
      if (!error) return;
      if (res.headersSent) res.destroy();
      else {
        res.removeHeader("Cache-Control");
        next(Object.assign(new Error("Файл не найден"), { statusCode: 404 }));
      }
    });
  } catch (error) {
    next(error);
  }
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
