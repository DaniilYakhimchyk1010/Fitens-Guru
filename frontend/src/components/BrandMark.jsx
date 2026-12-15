export default function BrandMark({ size = "md", showText = true }) {
  const isHero = size === "hero";
  return (
    <div
      className={`brand-mark brand-mark--${size}`}
      role={isHero ? "group" : undefined}
      aria-label="fitnes guru"
    >
      <img
        className="brand-mark__logo"
        src="/logo-fitnes-guru.jpg"
        alt={showText ? "" : "fitnes guru"}
        width={isHero ? 180 : size === "lg" ? 96 : 72}
        height={isHero ? 180 : size === "lg" ? 96 : 72}
        decoding="async"
        fetchPriority={isHero ? "high" : "auto"}
      />
      {showText ? (
        <div className="brand-mark__text">
          <span className="brand-mark__fitnes">fitnes</span>
          <span className="brand-mark__guru">guru</span>
        </div>
      ) : null}
    </div>
  );
}
