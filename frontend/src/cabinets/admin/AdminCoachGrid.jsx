import { CoachCardPreview } from "../../components/AdminCoachDetailModal";

export default function AdminCoachGrid({ coaches, onOpen }) {
  if (coaches.length === 0) return <p className="muted">Тренеров пока нет.</p>;
  return (
    <div className="coach-admin-grid">
      {coaches.map((coach) => (
        <CoachCardPreview key={coach.id} coach={coach} onOpen={() => onOpen(coach)} />
      ))}
    </div>
  );
}
