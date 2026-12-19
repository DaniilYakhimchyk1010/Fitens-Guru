const crypto = require("crypto");
const authService = require("../services/authService");

/** Новый номер сессии при входе: подброшенный заранее номер ничего не даёт. */
function signIn(req, user, extra = {}) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      Object.assign(req.session, { userId: user.id, roles: user.roles, ...extra });
      return resolve();
    });
  });
}

async function register(req, res) {
  if (req.session?.userId) {
    return res
      .status(403)
      .json({ message: "Вы уже вошли. Чтобы создать новый аккаунт, выйдите из этого" });
  }

  const user = await authService.register(req.body);
  await signIn(req, user);
  res.status(201).json({ user });
}

async function login(req, res) {
  const user = await authService.login(req.body);
  await signIn(req, user);
  res.json({ user });
}

async function me(req, res) {
  const user = await authService.getMeByUserId(req.session.userId);
  res.json(user);
}

async function patchMe(req, res) {
  const user = await authService.patchMeProfile(req.user.id, req.user.roles, req.body || {}, {
    sid: req.sessionID,
    googleLoginAt: req.session.googleLoginAt,
  });
  res.json(user);
}

async function logout(req, res, next) {
  req.session.destroy((error) => {
    if (error) {
      return next(error);
    }
    res.clearCookie("connect.sid");
    return res.json({ message: "Logged out" });
  });
}

async function googleOAuthStart(req, res, next) {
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
    await signIn(req, user, { googleLoginAt: Date.now() });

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

module.exports = {
  register,
  login,
  me,
  patchMe,
  logout,
  googleOAuthStart,
  googleOAuthCallback,
  googleOAuthStatus,
};
