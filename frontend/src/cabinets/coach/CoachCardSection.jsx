import { DataCard } from "../../components/Cards";
import CoachCardHub from "../../components/CoachCardHub";
import CoachListingHub from "../../components/CoachListingHub";
import CoachOffersPanel from "../../components/marketplace/CoachOffersPanel";
import CoachReviewsPanel from "../../components/marketplace/CoachReviewsPanel";

const VIEWS = [
  { id: "card", label: "Карточка", title: "Карточка тренера" },
  { id: "offers", label: "Тарифы", title: "Тарифы" },
  { id: "reviews", label: "Отзывы", title: "Отзывы клиентов" },
  { id: "listing", label: "Размещение", title: "Размещение в каталоге" },
];

/** Как тренера видят в каталоге: карточка, тарифы, отзывы и размещение. */
export default function CoachCardSection({ view, onViewChange, className }) {
  return (
    <DataCard id="app-section-coach-card" className={className} title={VIEWS.find((item) => item.id === view).title}>
      <div className="segmented-tabs coach-card-views" role="tablist" aria-label="Карточка, тарифы, отзывы и размещение">
        {VIEWS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={view === item.id}
            className={`segmented-tab agg-seg${view === item.id ? " is-active" : ""}`}
            onClick={() => onViewChange(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {view === "card" ? <CoachCardHub onOpenListing={() => onViewChange("listing")} /> : null}
      {view === "offers" ? <CoachOffersPanel /> : null}
      {view === "reviews" ? <CoachReviewsPanel /> : null}
      {view === "listing" ? <CoachListingHub onOpenCard={() => onViewChange("card")} /> : null}
    </DataCard>
  );
}
