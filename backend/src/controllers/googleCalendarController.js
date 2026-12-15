const crypto = require("crypto");
const googleCalendarService = require("../services/googleCalendarService");

async function status(req, res, next) {
  try {
    const data = await googleCalendarService.getConnectionStatus(req.user.id);
    res.json(data);
  } catch (error) {
    next(error);
  }
}

async function connect(req, res, next) {
  try {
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
  } catch (error) {
    next(error);
  }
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

async function disconnect(req, res, next) {
  try {
    const data = await googleCalendarService.disconnect(req.user.id);
    res.json(data);
  } catch (error) {
    next(error);
  }
}

async function listEvents(req, res, next) {
  try {
    const data = await googleCalendarService.listEvents(req.user);
    res.json(data);
  } catch (error) {
    next(error);
  }
}

async function createEvent(req, res, next) {
  try {
    const data = await googleCalendarService.createEvent(req.user, req.body || {});
    res.status(201).json(data);
  } catch (error) {
    next(error);
  }
}

async function removeEvent(req, res, next) {
  try {
    const data = await googleCalendarService.removeEvent(req.user, req.params.id);
    res.json(data);
  } catch (error) {
    next(error);
  }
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
