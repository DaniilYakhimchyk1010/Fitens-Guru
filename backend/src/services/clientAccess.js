/**
 * Что доступно клиенту. Приложение для клиента бесплатное. Свой план тренировок клиент составляет,
 * только пока у него нет тренера: с тренером план ведёт тренер. Работа с тренером, чат и питание появляются только с активным сотрудничеством
 * и берутся из тарифа тренера, который клиент оплатил (снимок в coach_engagements).
 */
const FEATURE_ERRORS = {
  coach: "У клиента нет активного сотрудничества с вами",
  selfPlan: "План тренировок составляет ваш тренер. Свой план доступен, пока у вас нет тренера",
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
      selfPlan: !fromCoach,
      coach: Boolean(fromCoach),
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
