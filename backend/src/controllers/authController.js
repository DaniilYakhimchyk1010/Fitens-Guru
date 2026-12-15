const crypto = require("crypto");
const authService = require("../services/authService");

async function register(req, res, next) {
  try {
    if (req.session?.userId) {
      return res
        .status(403)
        .json({ message: "Authenticated users cannot register new accounts" });
    }

    const user = await authService.register(req.body);
    req.session.userId = user.id;
    req.session.roles = user.roles;
    res.status(201).json({ user });
  } catch (error) {
    next(error);
  }
}

async function login(req, res, next) {
  try {
    const user = await authService.login(req.body);
    req.session.userId = user.id;
    req.session.roles = user.roles;
    res.json({ user });
  } catch (error) {
    next(error);
  }
}

async function me(req, res, next) {
  try {
    const user = await authService.getMeByUserId(req.session.userId);
    res.json(user);
  } catch (error) {
    next(error);
  }
}

async function patchMe(req, res, next) {
  try {
    const user = await authService.patchMeProfile(req.session.userId, req.user.roles, req.body || {});
    res.json(user);
  } catch (error) {
    next(error);
  }
}

async function logout(req, res, next) {
  try {
    req.session.destroy((error) => {
      if (error) {
        return next(error);
      }
      res.clearCookie("connect.sid");
      return res.json({ message: "Logged out" });
    });
  } catch (error) {
    next(error);
  }
}

async function googleOAuthStart(req, res, next) {
  try {
    const state = crypto.randomBytes(24).toString("hex");
    req.session.oauthState = state;
    req.session.save((err) => {
      if (err) return next(err);
      try {
        const url = authService.buildGoogleAuthUrl(state);
        return res.redirect(url);
      } catch (error) {
        return next(error);
      }
    });
  } catch (error) {
    next(error);
  }
}

async function googleOAuthCallback(req, res, next) {
  const appUrl = authService.publicAppBaseUrl();
  try {
    const { code, state, error: oauthError } = req.query;
    if (oauthError) {
      return res.redirect(`${appUrl}/?oauth=error&message=${encodeURIComponent(String(oauthError))}`);
    }
    if (!code || !state || state !== req.session.oauthState) {
      return res.redirect(`${appUrl}/?oauth=error&message=${encodeURIComponent("invalid_oauth_state")}`);
    }
    delete req.session.oauthState;

    const profile = await authService.exchangeGoogleCode(String(code));
    const { user } = await authService.loginOrRegisterWithGoogleProfile(profile);
    req.session.userId = user.id;
    req.session.roles = user.roles;

    req.session.save((err) => {
      if (err) return next(err);
      return res.redirect(`${appUrl}/?oauth=success`);
    });
  } catch (error) {
    const message = error.message || "oauth_failed";
    return res.redirect(`${appUrl}/?oauth=error&message=${encodeURIComponent(message)}`);
  }
}

function googleOAuthStatus(req, res) {
  res.json({ enabled: authService.isGoogleOAuthConfigured() });
}

function telegramAuthStatus(req, res) {
  res.json({ enabled: authService.isTelegramAuthConfigured() });
}

async function telegramLogin(req, res, next) {
  try {
    const initData = req.body?.initData ?? req.body?.init_data ?? "";
    const { user, created } = await authService.loginOrRegisterWithTelegram(initData);
    req.session.userId = user.id;
    req.session.roles = user.roles;
    req.session.save((err) => {
      if (err) return next(err);
      return res.status(created ? 201 : 200).json({ user, created });
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  register,
  login,
  me,
  patchMe,
  logout,
  googleOAuthStart,
  googleOAuthCallback,
  googleOAuthStatus,
  telegramAuthStatus,
  telegramLogin,
};
