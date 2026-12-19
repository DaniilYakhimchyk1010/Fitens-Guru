const coachNotesService = require("../services/coachNotesService");

async function list(req, res) {
  const data = await coachNotesService.listNotes(req.user);
  res.json(data);
}

async function create(req, res) {
  const data = await coachNotesService.createNote(req.user, req.body || {});
  res.status(201).json(data);
}

async function update(req, res) {
  const data = await coachNotesService.updateNote(req.user, req.params.id, req.body || {});
  res.json(data);
}

async function remove(req, res) {
  const data = await coachNotesService.removeNote(req.user, req.params.id);
  res.json(data);
}

module.exports = {
  list,
  create,
  update,
  remove,
};
