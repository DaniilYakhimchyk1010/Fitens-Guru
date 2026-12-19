const usersService = require("../services/usersService");

async function getUsers(req, res) {
  const users = await usersService.listUsers();
  res.json(users);
}

async function postUser(req, res) {
  const createdUser = await usersService.createUser(req.body);
  res.status(201).json(createdUser);
}

async function patchUserRole(req, res) {
  const updatedUser = await usersService.assignUserRole({
    userId: req.params.id,
    roleCode: req.body.roleCode,
    actorUserId: req.user.id,
  });
  res.json(updatedUser);
}

async function deleteUser(req, res) {
  const result = await usersService.deleteUser({
    userId: req.params.id,
    actorUserId: req.user.id,
  });
  res.json(result);
}

module.exports = {
  getUsers,
  postUser,
  patchUserRole,
  deleteUser,
};
