import { MACROS, num } from "./foodUtils";

function Row({ label, value, goal, unit }) {
  const over = goal && value > goal * 1.1;
  return (
    <div className={`nt-goal${over ? " is-over" : ""}`}>
      <span className="nt-goal__label">{label}</span>
      <span className="nt-goal__value">
        <b>{num(value)}</b>
        {goal ? ` из ${num(goal)}` : ""} {unit}
      </span>
      {goal ? (
        <span className="nt-goal__bar" aria-hidden="true">
          <span style={{ width: `${Math.min(100, (value / goal) * 100)}%` }} />
        </span>
      ) : null}
    </div>
  );
}

/** Сколько набрано за день и сколько задано; без нормы — только набранное. */
export default function GoalProgress({ totals, target }) {
  return (
    <div className="nt-goals">
      <Row label="Калории" value={totals.calories} goal={target?.calories} unit="ккал" />
      {MACROS.map((m) => (
        <Row key={m.key} label={m.label} value={totals[m.key]} goal={target?.[m.key]} unit="г" />
      ))}
    </div>
  );
}
