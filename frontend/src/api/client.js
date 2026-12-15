/**
 * По умолчанию `/api` — один origin с фронтом (nginx в Docker или proxy Vite в dev/preview).
 * Переопределение: `VITE_API_BASE_URL=http://127.0.0.1:4000/api` в `.env.development`.
 */
function resolveApiBaseUrl() {
  const fromEnv = import.meta.env.VITE_API_BASE_URL;
  if (fromEnv != null && String(fromEnv).trim() !== "") {
    return String(fromEnv).replace(/\/$/, "");
  }
  return "/api";
}
const API_BASE_URL = resolveApiBaseUrl();

function buildHeaders(extraHeaders = {}, isMultipart = false) {
  if (isMultipart) {
    return { ...extraHeaders };
  }
  return {
    "Content-Type": "application/json",
    ...extraHeaders,
  };
}

function clientReadQuery(clientScope) {
  if (clientScope == null || clientScope === "") return "";
  if (typeof clientScope === "number" && Number.isFinite(clientScope)) {
    return `?clientId=${encodeURIComponent(clientScope)}`;
  }
  if (typeof clientScope === "object") {
    const p = new URLSearchParams();
    if (clientScope.clientId != null && String(clientScope.clientId).trim() !== "") {
      p.set("clientId", String(clientScope.clientId).trim());
    }
    if (clientScope.clientEmail != null && String(clientScope.clientEmail).trim() !== "") {
      p.set("clientEmail", String(clientScope.clientEmail).trim());
    }
    const s = p.toString();
    return s ? `?${s}` : "";
  }
  if (typeof clientScope === "string" && /^\d+$/.test(String(clientScope).trim())) {
    return `?clientId=${encodeURIComponent(String(clientScope).trim())}`;
  }
  return "";
}

async function request(path, options = {}) {
  const { isMultipart, headers: headerOverrides, ...fetchOptions } = options;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: "include",
    ...fetchOptions,
    headers: buildHeaders(headerOverrides, Boolean(isMultipart)),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.message || "API request failed");
  }

  const raw = await response.text();
  if (!raw.trim()) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Отправка файла с ходом загрузки: fetch его не сообщает. */
function upload(path, formData, { onProgress, signal } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE_URL}${path}`);
    xhr.withCredentials = true;
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () =>
      xhr.status < 400
        ? resolve(xhr.response)
        : reject(new Error(xhr.response?.message || (xhr.status === 413 ? "Файл слишком большой" : "Не удалось отправить файл")));
    xhr.onerror = () => reject(new Error("Нет связи с сервером"));
    xhr.onabort = () => reject(new DOMException("Отменено", "AbortError"));
    signal?.addEventListener("abort", () => xhr.abort());
    xhr.send(formData);
  });
}

export const api = {
  getHealth: () => request("/health"),
  register: (payload) =>
    request("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  login: (payload) =>
    request("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  telegramAuthStatus: () => request("/auth/telegram/status"),
  loginWithTelegram: (initData) =>
    request("/auth/telegram", {
      method: "POST",
      body: JSON.stringify({ initData }),
    }),
  me: () => request("/auth/me"),
  patchMe: (payload) =>
    request("/auth/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  logout: () =>
    request("/auth/logout", {
      method: "POST",
    }),
  getRoles: () => request("/roles"),
  getUsers: () => request("/users"),
  assignClientToCoach: (coachId, clientId) =>
    request("/coach-clients", {
      method: "POST",
      body: JSON.stringify({ coachId, clientId }),
    }),
  getMyClients: () => request("/coach-clients/my-clients"),
  assignUserRole: (userId, roleCode) =>
    request(`/users/${userId}/role`, {
      method: "PATCH",
      body: JSON.stringify({ roleCode }),
    }),
  deleteUser: (userId) =>
    request(`/users/${userId}`, {
      method: "DELETE",
    }),
  createUser: (payload) =>
    request("/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getPrograms: (clientScope) =>
    request(`/programs${clientReadQuery(clientScope)}`),
  createProgram: (payload) =>
    request("/programs", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateProgram: (programId, payload) =>
    request(`/programs/${programId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteProgram: (programId) =>
    request(`/programs/${programId}`, {
      method: "DELETE",
    }),
  getMetrics: (clientScope) =>
    request(`/metrics${clientReadQuery(clientScope)}`),
  getStrengthProgress: (clientScope) =>
    request(`/metrics/strength${clientReadQuery(clientScope)}`),
  createMetric: (payload) =>
    request("/metrics", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getExercises: () => request("/exercises"),
  createExercise: (formData) =>
    request("/exercises", {
      method: "POST",
      body: formData,
      isMultipart: true,
    }),
  patchExercise: (exerciseId, formData) =>
    request(`/exercises/${exerciseId}`, {
      method: "PATCH",
      body: formData,
      isMultipart: true,
    }),
  deleteExercise: (exerciseId) =>
    request(`/exercises/${exerciseId}`, {
      method: "DELETE",
    }),
  getWorkoutTodos: (clientScope) =>
    request(`/workout-todos${clientReadQuery(clientScope)}`),
  deleteWorkoutTodo: (todoId) =>
    request(`/workout-todos/${todoId}`, {
      method: "DELETE",
    }),
  getTrainingDays: (clientScope) =>
    request(`/workout-todos/training-days${clientReadQuery(clientScope)}`),
  createTrainingDay: (weekdayCode) =>
    request("/workout-todos/training-days", {
      method: "POST",
      body: JSON.stringify({ weekdayCode }),
    }),
  deleteTrainingDay: (trainingDayId) =>
    request(`/workout-todos/training-days/${trainingDayId}`, {
      method: "DELETE",
    }),
  createWorkoutTodo: (payload) =>
    request("/workout-todos", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  completeWorkoutTodo: (todoId, payload) =>
    request(`/workout-todos/${todoId}/complete`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  setWorkoutTodoCoachComment: (todoId, payload) =>
    request(`/workout-todos/${todoId}/coach-comment`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getNotifications: () => request("/notifications"),
  markNotificationsReadAll: () =>
    request("/notifications/read-all", {
      method: "PATCH",
      body: JSON.stringify({}),
    }),
  getMyAccess: () => request("/engagements/access"),
  // Питание: продукты, план тренера, дневник клиента
  searchFoods: (q = "") => request(`/nutrition/foods?q=${encodeURIComponent(q)}`),
  createFood: (payload) => request("/nutrition/foods", { method: "POST", body: JSON.stringify(payload) }),
  deleteFood: (id) => request(`/nutrition/foods/${encodeURIComponent(id)}`, { method: "DELETE" }),
  getClientNutritionPlan: (clientId) => request(`/nutrition/clients/${encodeURIComponent(clientId)}/plan`),
  saveClientNutritionPlan: (clientId, payload) =>
    request(`/nutrition/clients/${encodeURIComponent(clientId)}/plan`, { method: "PUT", body: JSON.stringify(payload) }),
  getClientFoodDiary: (clientId, to) =>
    request(`/nutrition/clients/${encodeURIComponent(clientId)}/diary?to=${encodeURIComponent(to)}`),
  getNutritionDay: (date) => request(`/nutrition?date=${encodeURIComponent(date)}`),
  setPlanEaten: (payload) => request("/nutrition/eaten", { method: "PUT", body: JSON.stringify(payload) }),
  createFoodEntry: (payload) => request("/nutrition/entries", { method: "POST", body: JSON.stringify(payload) }),
  updateFoodEntry: (id, payload) =>
    request(`/nutrition/entries/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteFoodEntry: (id) => request(`/nutrition/entries/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // Чат. Собеседник: { coachId } у клиента, { clientId } у тренера
  getChatDialogs: () => request("/coach-chat/dialogs"),
  getChatUnread: () => request("/coach-chat/unread"),
  getChatMessages: (params) => request(`/coach-chat?${new URLSearchParams(params)}`),
  sendChatMessage: (payload) => request("/coach-chat", { method: "POST", body: JSON.stringify(payload) }),
  sendChatMedia: (peer, formData, options) => upload(`/coach-chat/media?${new URLSearchParams(peer)}`, formData, options),
  chatMediaUrl: (messageId) => `${API_BASE_URL}/coach-chat/media/${encodeURIComponent(messageId)}`,
  markChatRead: (payload) => request("/coach-chat/read", { method: "POST", body: JSON.stringify(payload) }),
  getCoachNotes: () => request("/coach-notes"),
  createCoachNote: (payload) =>
    request("/coach-notes", {
      method: "POST",
      body: JSON.stringify(payload || {}),
    }),
  updateCoachNote: (id, payload) =>
    request(`/coach-notes/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload || {}),
    }),
  deleteCoachNote: (id) =>
    request(`/coach-notes/${id}`, {
      method: "DELETE",
    }),
  getGoogleCalendarStatus: () => request("/google-calendar/status"),
  googleCalendarConnectUrl: () => `${API_BASE_URL}/google-calendar/connect`,
  disconnectGoogleCalendar: () =>
    request("/google-calendar/disconnect", {
      method: "POST",
    }),
  getGoogleCalendarEvents: () => request("/google-calendar/events"),
  createGoogleCalendarEvent: (payload) =>
    request("/google-calendar/events", {
      method: "POST",
      body: JSON.stringify(payload || {}),
    }),
  deleteGoogleCalendarEvent: (id) =>
    request(`/google-calendar/events/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  getGoogleOAuthStatus: () => request("/auth/oauth/google/status"),
  googleOAuthStartUrl: () => `${API_BASE_URL}/auth/oauth/google`,
  getCoachProfiles: () => request("/coach-profiles"),
  updateCoachProfile: (userId, formData) =>
    request(`/coach-profiles/${userId}`, {
      method: "PATCH",
      body: formData,
      isMultipart: true,
    }),
  getAdminCoachOverview: (coachId) =>
    request(`/admin/coaches/${encodeURIComponent(coachId)}`),
  getAdminCoachChat: (coachId, clientId) =>
    request(
      `/admin/coaches/${encodeURIComponent(coachId)}/chats/${encodeURIComponent(clientId)}`
    ),
  getAdminClientOverview: (clientId) =>
    request(`/admin/clients/${encodeURIComponent(clientId)}`),
  getAdminClientChat: (clientId) =>
    request(`/admin/clients/${encodeURIComponent(clientId)}/chat`),
  getMyClientProfile: () => request("/client-profiles/me"),
  updateMyClientProfile: (formData) =>
    request("/client-profiles/me", {
      method: "PATCH",
      body: formData,
      isMultipart: true,
    }),

  // --- Карточка тренера (агрегатор)
  getCoachDictionaries: () => request("/coach-dictionaries"),
  getMyCoachCard: () => request("/coach/card"),
  updateMyCoachCard: (formData) =>
    request("/coach/card", { method: "PATCH", body: formData, isMultipart: true }),
  setMyCoachSpecializations: (codes) =>
    request("/coach/card/specializations", { method: "PUT", body: JSON.stringify({ codes }) }),
  addMyCoachCertificate: (formData) =>
    request("/coach/card/certificates", { method: "POST", body: formData, isMultipart: true }),
  deleteMyCoachCertificate: (certificateId) =>
    request(`/coach/card/certificates/${encodeURIComponent(certificateId)}`, { method: "DELETE" }),
  submitMyCoachCard: () => request("/coach/card/submit", { method: "POST" }),
  // Набор клиентов: { limit, activeClients, slotsLeft, isBusy }
  getMyCoachCapacity: () => request("/coach/card/capacity"),
  setMyCoachCapacity: (limit) =>
    request("/coach/card/capacity", { method: "PUT", body: JSON.stringify({ limit }) }),

  // --- Модерация карточек (администратор)
  getCoachModerationQueue: (status = "pending") =>
    request(`/admin/coach-moderation?status=${encodeURIComponent(status)}`),
  getCoachCardForModeration: (coachId) =>
    request(`/admin/coach-moderation/${encodeURIComponent(coachId)}`),
  moderateCoachCard: (coachId, action, comment) =>
    request(`/admin/coach-moderation/${encodeURIComponent(coachId)}/${encodeURIComponent(action)}`, {
      method: "POST",
      body: JSON.stringify({ comment: comment || undefined }),
    }),
  verifyCoachCertificate: (certificateId, verified) =>
    request(`/admin/coach-moderation/certificates/${encodeURIComponent(certificateId)}/verify`, {
      method: "POST",
      body: JSON.stringify({ verified }),
    }),

  // --- Размещение тренера в каталоге и учебная касса
  getMyListing: () => request("/coach/listing"),
  startListingCheckout: (planCode) =>
    request("/coach/listing/checkout", { method: "POST", body: JSON.stringify({ planCode }) }),
  // --- Каталог тренеров, сотрудничество, отзывы (агрегатор)
  getCatalogFilters: () => request("/catalog/filters"),
  searchCatalog: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value === undefined || value === null || value === "" || value === false) return;
      if (Array.isArray(value)) {
        if (value.length) qs.set(key, value.join(","));
      } else qs.set(key, value === true ? "1" : String(value));
    });
    const query = qs.toString();
    return request(`/catalog/coaches${query ? `?${query}` : ""}`);
  },
  getCatalogCoach: (coachId) => request(`/catalog/coaches/${encodeURIComponent(coachId)}`),
  getCatalogReviews: (coachId, { offset = 0, limit = 10, rating } = {}) =>
    request(
      `/catalog/coaches/${encodeURIComponent(coachId)}/reviews?offset=${offset}&limit=${limit}${rating ? `&rating=${rating}` : ""}`
    ),
  getMyEngagements: () => request("/engagements"),
  requestEngagement: (payload) => request("/engagements", { method: "POST", body: JSON.stringify(payload || {}) }),
  cancelEngagement: (id) => request(`/engagements/${encodeURIComponent(id)}/cancel`, { method: "POST" }),
  payEngagement: (id) => request(`/engagements/${encodeURIComponent(id)}/pay`, { method: "POST" }),
  endEngagement: (id, reason) =>
    request(`/engagements/${encodeURIComponent(id)}/end`, { method: "POST", body: JSON.stringify({ reason }) }),
  saveEngagementReview: (id, payload) =>
    request(`/engagements/${encodeURIComponent(id)}/review`, { method: "PUT", body: JSON.stringify(payload || {}) }),
  getMyCoachOffers: () => request("/coach/offers"),
  createCoachOffer: (payload) => request("/coach/offers", { method: "POST", body: JSON.stringify(payload || {}) }),
  updateCoachOffer: (id, payload) =>
    request(`/coach/offers/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(payload || {}) }),
  setCoachOfferActive: (id, isActive) =>
    request(`/coach/offers/${encodeURIComponent(id)}/active`, { method: "POST", body: JSON.stringify({ isActive }) }),
  getCoachEngagements: (status) =>
    request(`/coach/engagements${status ? `?status=${encodeURIComponent(status)}` : ""}`),
  acceptEngagement: (id, message) =>
    request(`/coach/engagements/${encodeURIComponent(id)}/accept`, { method: "POST", body: JSON.stringify({ message }) }),
  rejectEngagement: (id, reason) =>
    request(`/coach/engagements/${encodeURIComponent(id)}/reject`, { method: "POST", body: JSON.stringify({ reason }) }),
  getMyCoachReviews: () => request("/coach/reviews"),
  replyToReview: (id, text) =>
    request(`/coach/reviews/${encodeURIComponent(id)}/reply`, { method: "PUT", body: JSON.stringify({ text }) }),

  // Свои тренировки клиента и тренировки других пользователей
  getMyUserWorkouts: () => request("/user-workouts"),
  getPublicWorkouts: ({ q = "", muscle = "", sort = "popular", offset = 0 } = {}) =>
    request(`/user-workouts/public?${new URLSearchParams({ q, muscle, sort, offset })}`),
  getUserWorkout: (id) => request(`/user-workouts/${encodeURIComponent(id)}`),
  createUserWorkout: (payload) => request("/user-workouts", { method: "POST", body: JSON.stringify(payload) }),
  updateUserWorkout: (id, payload) =>
    request(`/user-workouts/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteUserWorkout: (id) => request(`/user-workouts/${encodeURIComponent(id)}`, { method: "DELETE" }),
  publishUserWorkout: (id, published) =>
    request(`/user-workouts/${encodeURIComponent(id)}/${published ? "publish" : "unpublish"}`, { method: "POST" }),
  copyUserWorkout: (id) => request(`/user-workouts/${encodeURIComponent(id)}/copy`, { method: "POST" }),
  scheduleUserWorkout: (id, weekdays) =>
    request(`/user-workouts/${encodeURIComponent(id)}/schedule`, { method: "PUT", body: JSON.stringify({ weekdays }) }),

  // Модерация: настройки, стоп-слова, тренировки, отзывы, журнал
  getModerationSettings: () => request("/admin/moderation/settings"),
  updateModerationSettings: (payload) =>
    request("/admin/moderation/settings", { method: "PUT", body: JSON.stringify(payload) }),
  getStopWords: () => request("/admin/moderation/stop-words"),
  addStopWords: (payload) => request("/admin/moderation/stop-words", { method: "POST", body: JSON.stringify(payload) }),
  updateStopWord: (id, action) =>
    request(`/admin/moderation/stop-words/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ action }) }),
  deleteStopWord: (id) => request(`/admin/moderation/stop-words/${encodeURIComponent(id)}`, { method: "DELETE" }),
  checkModerationText: (text) =>
    request("/admin/moderation/check", { method: "POST", body: JSON.stringify({ text }) }),
  getModerationEvents: () => request("/admin/moderation/events"),
  getWorkoutsForModeration: (status) => request(`/admin/moderation/workouts?status=${encodeURIComponent(status)}`),
  moderateWorkout: (id, decision, comment = "") =>
    request(`/admin/moderation/workouts/${encodeURIComponent(id)}/${decision}`, {
      method: "POST",
      body: JSON.stringify({ comment }),
    }),
  getReviewsForModeration: (hidden) => request(`/admin/reviews?hidden=${encodeURIComponent(hidden)}`),
  setReviewHidden: (id, hidden, reason = "") =>
    request(`/admin/reviews/${encodeURIComponent(id)}/hidden`, { method: "POST", body: JSON.stringify({ hidden, reason }) }),

  getMockCheckout: (token) => request(`/checkout/mock/${encodeURIComponent(token)}`),
  completeMockCheckout: (token, outcome) =>
    request(`/checkout/mock/${encodeURIComponent(token)}/complete`, {
      method: "POST",
      body: JSON.stringify({ outcome }),
    }),
};
