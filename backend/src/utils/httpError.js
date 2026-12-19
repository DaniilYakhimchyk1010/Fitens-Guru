/** Ошибка с HTTP-статусом: обработчик в app.js вернёт клиенту этот статус и текст. */
function httpError(statusCode, message, extra = {}) {
  return Object.assign(new Error(message), { statusCode }, extra);
}

module.exports = httpError;
