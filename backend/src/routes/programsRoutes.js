const express = require("express");
const programsController = require("../controllers/programsController");

const router = express.Router();

router.get("/", programsController.getClientPrograms);
router.post("/", programsController.postClientProgram);
router.patch("/:id", programsController.patchClientProgram);
router.delete("/:id", programsController.deleteClientProgram);

module.exports = router;
