const usersService = require("../services/usersService");

async function getUsers(req, res, next) {
  try {
    const users = await usersService.listUsers();
    res.json(users);
  } catch (error) {
    next(error);
  }
}

async function postUser(req, res, next) {
  try {
    const createdUser = await usersService.createUser(req.body);
    res.status(201).json(createdUser);
  } catch (error) {
    next(error);
  }
}

async function patchUserRole(req, res, next) {
  try {
    const updatedUser = await usersService.assignUserRole({
      userId: req.params.id,
      roleCode: req.body.roleCode,
      actorUserId: req.user.id,
    });
    res.json(updatedUser);
  } catch (error) {
    next(error);
  }
}

async function deleteUser(req, res, next) {
  try {
    const result = await usersService.deleteUser({
      userId: req.params.id,
      actorUserId: req.user.id,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getUsers,
  postUser,
  patchUserRole,
  deleteUser,
};
