import { useState } from "react";
import ExerciseInstructionSheet from "../components/ExerciseInstructionSheet";

/** Прошлые выполнения того же упражнения, новые сверху. */
function exerciseHistory(todos, current) {
  return todos
    .filter((t) => {
      if (!t.is_completed) return false;
      if (current.exercise_id && t.exercise_id) {
        return String(t.exercise_id) === String(current.exercise_id);
      }
      return Boolean(current.exercise_name) && t.exercise_name === current.exercise_name;
    })
    .sort((a, b) => {
      const da = a.completed_at ? new Date(a.completed_at).getTime() : 0;
      const db = b.completed_at ? new Date(b.completed_at).getTime() : 0;
      return db - da;
    })
    .slice(0, 12)
    .map((t) => {
      const d = t.completed_at ? new Date(t.completed_at) : null;
      return {
        id: t.id,
        weightKg: t.actual_weight_kg,
        sets: t.actual_sets,
        reps: t.actual_reps,
        dateLabel: d
          ? d.toLocaleDateString("ru-RU", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })
          : "—",
        dateShort: d
          ? d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" })
          : "—",
      };
    });
}

/** Инструкция к упражнению из плана с историей. Для каждого задания открывается с первой вкладки (key). */
export default function TodoInstructionSheet({ todos, todoId, onClose }) {
  const [tab, setTab] = useState("about");
  const todo = todos.find((item) => String(item.id) === String(todoId));
  if (!todo) return null;
  return (
    <ExerciseInstructionSheet
      open
      todo={todo}
      activeTab={tab}
      onTabChange={setTab}
      onClose={onClose}
      historyItems={exerciseHistory(todos, todo)}
    />
  );
}
