const express = require("express");
const usersController = require("../controllers/usersController");
const { requireRole } = require("../middlewares/authMiddleware");

const router = express.Router();

router.get("/", requireRole(["ADMIN"]), usersController.getUsers);
router.post("/", requireRole(["ADMIN"]), usersController.postUser);
router.patch("/:id/role", requireRole(["ADMIN"]), usersController.patchUserRole);
router.delete("/:id", requireRole(["ADMIN"]), usersController.deleteUser);

module.exports = router;
