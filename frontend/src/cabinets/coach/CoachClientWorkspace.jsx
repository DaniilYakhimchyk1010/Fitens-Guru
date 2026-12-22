import AssignExerciseForm from "../../components/coach/AssignExerciseForm";
import ClientNutritionPanel from "../../components/nutrition/ClientNutritionPanel";
import { formatFullName } from "../../utils/userFormat";
import { isoWeekdayCodeFromDate } from "../../utils/workoutCalendar";
import CoachClientProfileCard from "./CoachClientProfileCard";

const TABS = [
  { id: "client", label: "Клиент" },
  { id: "assign", label: "Назначить" },
  { id: "schedule", label: "Расписание" },
  { id: "nutrition", label: "Питание" },
  { id: "metrics", label: "Замеры" },
];

/** Открытый клиент: профиль, назначение упражнений и питание. Расписание и замеры показаны ниже на всю ширину. */
export default function CoachClientWorkspace({ data, calendar, tab, onTabChange, onBack, onOpenChat }) {
  const { selected, selectedId } = data;
  const selectedWeekday = isoWeekdayCodeFromDate(calendar.selectedDate);
  return (
    <>
      <div className="coach-workspace-backrow">
        <button type="button" className="coach-workspace-back" onClick={onBack}>
          ← К клиентам
        </button>
        <strong className="coach-workspace-backrow__name">
          {formatFullName(selected) || selected?.email || "Клиент"}
        </strong>
      </div>
      <div className="coach-workspace-tabs" role="tablist" aria-label="Разделы работы с клиентом">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`coach-workspace-tabs__btn${tab === item.id ? " is-active" : ""}`}
            onClick={() => onTabChange(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "client" ? (
        <>
          <CoachClientProfileCard
            client={selected}
            metrics={data.metrics}
            trainingDays={data.trainingDays}
            programs={data.programs}
            workoutTodos={data.todos}
          />
          <div className="coach-workspace-shortcuts">
            <button type="button" className="link-btn" onClick={onOpenChat}>
              Открыть переписку
            </button>
            <button type="button" className="link-btn" onClick={() => onTabChange("schedule")}>
              Открыть тренировки
            </button>
          </div>
        </>
      ) : null}

      {/* Скрыта, а не размонтирована: черновик не пропадает при переходе в «Расписание». */}
      <div hidden={tab !== "assign"}>
        {selected?.includes_training ? (
          <AssignExerciseForm
            key={selectedId}
            exercises={data.exercises}
            activeDays={calendar.activeWeekdays}
            defaultDay={calendar.activeWeekdays.has(selectedWeekday) ? selectedWeekday : null}
            onAssign={(form) => data.assignExercise(form, calendar.selectedDate)}
          />
        ) : (
          <p className="muted">В тариф клиента не входят тренировки, план он составляет сам.</p>
        )}
      </div>

      {tab === "nutrition" ? <ClientNutritionPanel key={selectedId} clientId={selectedId} /> : null}
    </>
  );
}
