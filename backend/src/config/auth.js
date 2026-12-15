const JWT_EXPIRES_IN = "7d";

module.exports = {
  jwtSecret: process.env.JWT_SECRET || "dev_jwt_secret_change_me",
  jwtExpiresIn: JWT_EXPIRES_IN,
};
