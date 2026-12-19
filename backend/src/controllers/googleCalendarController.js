const crypto = require("crypto");
const googleCalendarService = require("../services/googleCalendarService");

async function status(req, res) {
  const data = await googleCalendarService.getConnectionStatus(req.user.id);
  res.json(data);
}

async function connect(req, res, next) {
  const state = crypto.randomBytes(24).toString("hex");
  req.session.googleCalendarOAuthState = state;
  req.session.save((err) => {
    if (err) return next(err);
    try {
      const url = googleCalendarService.buildConnectUrl(state);
      return res.redirect(url);
    } catch (error) {
      return next(error);
    }
  });
}

async function callback(req, res, next) {
  const appUrl = googleCalendarService.publicAppBaseUrl();
  try {
    const { code, state, error: oauthError } = req.query;
    if (oauthError) {
      return res.redirect(
        `${appUrl}/?oauth_calendar=error&message=${encodeURIComponent(String(oauthError))}`
      );
    }
    if (!code || !state || state !== req.session.googleCalendarOAuthState) {
      return res.redirect(
        `${appUrl}/?oauth_calendar=error&message=${encodeURIComponent("invalid_oauth_state")}`
      );
    }
    delete req.session.googleCalendarOAuthState;

    if (!req.session.userId) {
      return res.redirect(
        `${appUrl}/?oauth_calendar=error&message=${encodeURIComponent("login_required")}`
      );
    }

    const tokens = await googleCalendarService.exchangeCodeForTokens(String(code));
    await googleCalendarService.saveOAuthTokens(req.session.userId, tokens);

    req.session.save((err) => {
      if (err) return next(err);
      return res.redirect(`${appUrl}/?oauth_calendar=success`);
    });
  } catch (error) {
    const message = error.message || "oauth_calendar_failed";
    return res.redirect(`${appUrl}/?oauth_calendar=error&message=${encodeURIComponent(message)}`);
  }
}

async function disconnect(req, res) {
  const data = await googleCalendarService.disconnect(req.user.id);
  res.json(data);
}

async function listEvents(req, res) {
  const data = await googleCalendarService.listEvents(req.user);
  res.json(data);
}

async function createEvent(req, res) {
  const data = await googleCalendarService.createEvent(req.user, req.body || {});
  res.status(201).json(data);
}

async function removeEvent(req, res) {
  const data = await googleCalendarService.removeEvent(req.user, req.params.id);
  res.json(data);
}

module.exports = {
  status,
  connect,
  callback,
  disconnect,
  listEvents,
  createEvent,
  removeEvent,
};
