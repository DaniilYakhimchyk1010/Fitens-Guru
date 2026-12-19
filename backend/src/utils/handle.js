/**
 * Обработчик маршрута из функции: fn(req) → тело ответа, undefined → 204.
 * Ошибки ловить не нужно: Express 5 сам передаёт их в обработчик ошибок.
 */
const handle = (fn, status = 200) => async (req, res) => {
  const data = await fn(req);
  if (data === undefined) res.status(204).end();
  else res.status(status).json(data);
};

module.exports = handle;
