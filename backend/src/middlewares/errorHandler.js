const { Prisma } = require("@prisma/client");

/**
 * Известные ошибки Prisma → понятный HTTP-ответ без деталей БД
 * (имена таблиц, ограничений и SQL не уходят клиенту).
 */
const PRISMA_ERROR_MAP = {
  P2002: [409, "Запись с такими данными уже существует"], // unique constraint
  P2003: [409, "Нельзя удалить: запись используется в других разделах"], // foreign key
  P2025: [404, "Запись не найдена"], // record not found
};

function errorHandler(err, req, res, next) {
  if (err instanceof Prisma.PrismaClientKnownRequestError && PRISMA_ERROR_MAP[err.code]) {
    const [status, message] = PRISMA_ERROR_MAP[err.code];
    return res.status(status).json({ message });
  }
  // Нарушение CHECK-ограничения (SQLSTATE 23514): Prisma не типизирует его отдельно.
  if (err instanceof Prisma.PrismaClientUnknownRequestError && /code: "23514"/.test(err.message)) {
    console.error(err);
    return res.status(400).json({ message: "Проверьте введённые данные" });
  }
  if (err instanceof Prisma.PrismaClientValidationError) {
    console.error(err);
    return res.status(400).json({ message: "Проверьте введённые данные" });
  }
  console.error(err);
  res.status(500).json({
    message: "Сервис временно недоступен. Попробуйте позже",
  });
}

module.exports = errorHandler;
