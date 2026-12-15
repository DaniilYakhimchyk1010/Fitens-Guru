import { useId } from "react";

export function StatCard({ title, value, subtitle }) {
  const titleId = useId();
  return (
    <section className="card stat-card" aria-labelledby={titleId}>
      <p className="label" id={titleId}>
        {title}
      </p>
      <h3>{value}</h3>
      {subtitle ? <p className="muted">{subtitle}</p> : null}
    </section>
  );
}

export function DataCard({
  title,
  children,
  id: sectionId,
  className: sectionClassName,
  headerRight = null,
}) {
  const headingId = useId();
  return (
    <section
      id={sectionId}
      className={["card", "data-card", sectionClassName].filter(Boolean).join(" ")}
      aria-labelledby={headingId}
    >
      <div className={`card-header${headerRight ? " card-header--with-aside" : ""}`}>
        <h2 id={headingId}>{title}</h2>
        {headerRight}
      </div>
      {children}
    </section>
  );
}
