/**
 * Что доступно клиенту. Приложение для клиента бесплатное. Свой план тренировок клиент составляет сам,
 * пока тренировки не входят в тариф его тренера: если входят, план ведёт тренер. Тренировки с тренером,
 * чат и питание берутся из тарифа, который клиент оплатил (снимок в coach_engagements).
 */
const FEATURE_ERRORS = {
  training: "Тренировки не входят в тариф клиента",
  selfPlan: "План тренировок составляет ваш тренер. Свой план доступен, пока тренировки не входят в ваш тариф",
  chat: "Чат доступен, когда у вас есть тренер и чат входит в его тариф",
  nutrition: "Дневник питания доступен, когда питание входит в тариф вашего тренера",
};

async function getClientAccess(userId) {
  // Поздний require: engagementsService сам зависит от модулей, которые подключают этот файл.
  const fromCoach = await require("./engagementsService").getCurrentFeatures(userId);
  return {
    hasCoach: Boolean(fromCoach),
    coachId: fromCoach?.coachId ?? null,
    features: {
      selfPlan: !fromCoach?.training,
      coach: Boolean(fromCoach),
      training: Boolean(fromCoach?.training),
      chat: Boolean(fromCoach?.chat),
      nutrition: Boolean(fromCoach?.nutrition),
    },
  };
}

async function assertClientFeature(userId, feature) {
  const access = await getClientAccess(userId);
  if (!access.features[feature]) {
    const error = new Error(FEATURE_ERRORS[feature] || "Функция недоступна");
    error.statusCode = 403;
    error.code = "FEATURE_UNAVAILABLE";
    throw error;
  }
  return access;
}

module.exports = { getClientAccess, assertClientFeature };
