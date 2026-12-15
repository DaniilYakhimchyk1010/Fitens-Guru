const { Pool } = require("pg");
const env = require("../config/env");

const pool = new Pool(
  process.env.DATABASE_URL
    ? { connectionString: env.databaseUrl }
    : {
        host: env.db.host,
        port: env.db.port,
        database: env.db.database,
        user: env.db.user,
        password: env.db.password,
      }
);

// Облачная база закрывает простаивающие соединения. Без обработчика это роняет процесс;
// пул сам откроет новое соединение при следующем запросе.
pool.on("error", (error) => console.error("[db] соединение закрыто:", error.message));

module.exports = pool;
