const express = require("express");
const pool = require("../db/pool");

const router = express.Router();

router.get("/", async (req, res, next) => {
  try {
    const result = await pool.query("SELECT NOW() AS db_time");
    res.json({
      status: "ok",
      dbTime: result.rows[0].db_time,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
