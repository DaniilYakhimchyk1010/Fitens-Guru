/**
 * Силовой прогресс клиента по истории выполнения (workout_logs):
 * рекорды по упражнениям, расчётный максимум на 1 повтор (формула Эпли), объём по неделям и мышцам.
 */
const workoutLogsRepository = require("../repositories/workoutLogsRepository");
const { resolveClientIdForRead } = require("./clientReadScope");

const WEEKS = 8;
const DAY_MS = 24 * 60 * 60 * 1000;

const num = (v) => (v == null || v === "" ? null : Number(v));

/** Расчётный максимум на 1 повтор: вес × (1 + повторы / 30). */
function estimate1rm(weight, reps) {
  if (!weight || !reps) return null;
  return reps === 1 ? weight : Math.round(weight * (1 + reps / 30));
}

function ymd(date) {
  return date.toISOString().slice(0, 10);
}

/** Понедельник недели для даты YYYY-MM-DD (в UTC, без сдвига часовых поясов). */
function weekStart(ymdStr) {
  const d = new Date(`${ymdStr}T00:00:00Z`);
  const shift = (d.getUTCDay() + 6) % 7;
  return ymd(new Date(d.getTime() - shift * DAY_MS));
}

function buildStrengthProgress(rows, todayYmd) {
  const byExercise = new Map();
  const workoutDays = new Set();

  for (const r of rows) {
    const weight = num(r.weight_kg);
    const sets = num(r.sets) || 1;
    const reps = num(r.reps);
    // У старых записей подходов по отдельности нет: считаем их одинаковыми.
    const details = Array.isArray(r.set_details) && r.set_details.length ? r.set_details : null;
    const each = details || Array.from({ length: sets }, () => ({ weight, reps }));
    const sum = (f) => each.reduce((total, s) => total + f(s), 0);
    const date = r.performed_on;
    workoutDays.add(date);
    const key = r.exercise_id ? `id:${r.exercise_id}` : `name:${String(r.exercise_name).toLowerCase()}`;
    if (!byExercise.has(key)) {
      byExercise.set(key, {
        key,
        exerciseId: r.exercise_id ? Number(r.exercise_id) : null,
        name: r.exercise_name,
        muscleGroup: r.muscle_group || null,
        sessions: [],
      });
    }
    byExercise.get(key).sessions.push({
      date,
      weight,
      sets,
      reps,
      details,
      volume: Math.round(sum((s) => (s.weight || 0) * (s.reps || 0)) * 100) / 100,
      totalReps: sum((s) => s.reps || 0),
      e1rm: Math.max(0, ...each.map((s) => estimate1rm(s.weight, s.reps) || 0)) || null,
    });
  }

  const recordFrom = ymd(new Date(new Date(`${todayYmd}T00:00:00Z`).getTime() - 30 * DAY_MS));
  let recordsLast30 = 0;

  const exercises = [...byExercise.values()].map((ex) => {
    const weighted = ex.sessions.some((s) => s.weight);
    // Для упражнений с весом прогресс — расчётный максимум, для упражнений с весом тела — повторы за тренировку.
    const score = (s) => (weighted ? s.e1rm || 0 : s.totalReps || 0);
    let best = null;
    const records = [];
    for (const s of ex.sessions) {
      if (score(s) > 0 && (!best || score(s) > score(best))) {
        best = s;
        records.push(s.date);
      }
    }
    // Первый результат — точка отсчёта, а не рекорд.
    const newRecords = records.slice(1);
    recordsLast30 += newRecords.filter((d) => d >= recordFrom).length;
    const first = ex.sessions[0];
    const last = ex.sessions[ex.sessions.length - 1];
    const change =
      score(first) > 0 && ex.sessions.length > 1
        ? Math.round(((score(last) - score(first)) / score(first)) * 100)
        : null;
    return {
      key: ex.key,
      exerciseId: ex.exerciseId,
      name: ex.name,
      muscleGroup: ex.muscleGroup,
      metric: weighted ? "e1rm" : "reps",
      sessions: ex.sessions,
      best,
      bestWeight: weighted ? Math.max(...ex.sessions.map((s) => s.weight || 0)) : null,
      last,
      lastIsRecord: newRecords.length > 0 && newRecords[newRecords.length - 1] === last.date,
      changePct: change,
    };
  });
  exercises.sort((a, b) => (a.last.date < b.last.date ? 1 : a.last.date > b.last.date ? -1 : 0));

  const currentWeek = weekStart(todayYmd);
  const weeks = [];
  for (let i = WEEKS - 1; i >= 0; i -= 1) {
    const start = ymd(new Date(new Date(`${currentWeek}T00:00:00Z`).getTime() - i * 7 * DAY_MS));
    weeks.push({ weekStart: start, volume: 0, workouts: 0 });
  }
  const weekIndex = new Map(weeks.map((w, i) => [w.weekStart, i]));
  const daysPerWeek = new Map();
  const muscles = new Map();
  for (const ex of exercises) {
    for (const s of ex.sessions) {
      const i = weekIndex.get(weekStart(s.date));
      if (i != null) {
        weeks[i].volume += s.volume;
        if (!daysPerWeek.has(i)) daysPerWeek.set(i, new Set());
        daysPerWeek.get(i).add(s.date);
      }
      if (s.date >= recordFrom && ex.muscleGroup) {
        muscles.set(ex.muscleGroup, (muscles.get(ex.muscleGroup) || 0) + (s.totalReps ? s.sets : 0));
      }
    }
  }
  for (const [i, days] of daysPerWeek) weeks[i].workouts = days.size;

  return {
    summary: {
      workouts: workoutDays.size,
      workoutsThisWeek: weeks[weeks.length - 1].workouts,
      volumeThisWeek: weeks[weeks.length - 1].volume,
      volumePrevWeek: weeks[weeks.length - 2].volume,
      recordsLast30,
    },
    weeks,
    muscles: [...muscles.entries()]
      .map(([group, sets]) => ({ group, sets }))
      .sort((a, b) => b.sets - a.sets),
    exercises,
  };
}

async function getStrengthProgress(params) {
  const clientId = await resolveClientIdForRead(params);
  const rows = await workoutLogsRepository.listForClient(clientId);
  return buildStrengthProgress(rows, ymd(new Date()));
}

module.exports = { getStrengthProgress, buildStrengthProgress, estimate1rm };
