const express = require("express");
const controller = require("../controllers/coachCardController");

/** /api/coach-dictionaries — справочники для карточки и каталога (публичные). */
const router = express.Router();
router.get("/", controller.getDictionaries);

module.exports = router;
