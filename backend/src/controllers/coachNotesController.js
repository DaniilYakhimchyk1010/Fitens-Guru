const coachNotesService = require("../services/coachNotesService");

async function list(req, res, next) {
  try {
    const data = await coachNotesService.listNotes(req.user);
    res.json(data);
  } catch (error) {
    next(error);
  }
}

async function create(req, res, next) {
  try {
    const data = await coachNotesService.createNote(req.user, req.body || {});
    res.status(201).json(data);
  } catch (error) {
    next(error);
  }
}

async function update(req, res, next) {
  try {
    const data = await coachNotesService.updateNote(req.user, req.params.id, req.body || {});
    res.json(data);
  } catch (error) {
    next(error);
  }
}

async function remove(req, res, next) {
  try {
    const data = await coachNotesService.removeNote(req.user, req.params.id);
    res.json(data);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  list,
  create,
  update,
  remove,
};
