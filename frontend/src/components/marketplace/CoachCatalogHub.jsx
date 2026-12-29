import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../api/client";
import { formatDateLongRu, formatMoney } from "../../constants/money";
import MockCheckoutModal from "../MockCheckoutModal";
import { useNativeBack } from "../../native";
import { Avatar, Button, EmptyState, Field, Sheet, SkeletonList, StatusBadge, useDelayedLoading, useUi } from "../ui";
import ReviewSheet from "./ReviewSheet";
import CoachProfileView from "./CoachProfileView";
import { countLabel, formatRating, WORK_FORMAT_LABELS } from "./format";
import "../../styles/marketplace.css";

/**
 * Каталог тренеров для клиента (DESIGN_RULES.md, 8.6 и 9).
 *
 * Поиск, кнопка «Фильтры» и список — одинаково на телефоне и компьютере. Все фильтры — в шторке.
 * В строке тренера только то, по чему выбирают: имя, чем занимается, рейтинг, цена.
 */
const EMPTY_FILTERS = {
  q: "",
  specs: [],
  format: "",
  city: "",
  priceMax: "",
  ratingMin: "",
  experienceMin: "",
  available: false,
  nutrition: false,
  verified: false,
  withReviews: false,
};

const RATING_OPTIONS = [
  { value: "", label: "Любой" },
  { value: "4.5", label: "от 4,5" },
  { value: "4", label: "от 4" },
  { value: "3", label: "от 3" },
];
const EXPERIENCE_OPTIONS = [
  { value: "", label: "Любой" },
  { value: "1", label: "от 1 года" },
  { value: "3", label: "от 3 лет" },
  { value: "5", label: "от 5 лет" },
  { value: "10", label: "от 10 лет" },
];
const TOGGLES = [
  { key: "available", label: "Принимает клиентов" },
  { key: "withReviews", label: "С отзывами" },
  { key: "verified", label: "Проверенные дипломы" },
  { key: "nutrition", label: "Составляет питание" },
];

function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

/** Подписи применённых фильтров — для чипов с «×». */
function appliedChips(filters, options) {
  const chips = [];
  const specName = (code) => options?.specializations?.find((s) => s.code === code)?.name || code;
  filters.specs.forEach((code) => chips.push({ key: `spec:${code}`, label: specName(code) }));
  if (filters.format) chips.push({ key: "format", label: WORK_FORMAT_LABELS[filters.format] });
  if (filters.city) chips.push({ key: "city", label: filters.city });
  if (filters.priceMax) chips.push({ key: "priceMax", label: `до ${filters.priceMax} BYN` });
  if (filters.ratingMin) chips.push({ key: "ratingMin", label: `рейтинг ${RATING_OPTIONS.find((o) => o.value === filters.ratingMin)?.label}` });
  if (filters.experienceMin) chips.push({ key: "experienceMin", label: `опыт ${EXPERIENCE_OPTIONS.find((o) => o.value === filters.experienceMin)?.label}` });
  TOGGLES.forEach((t) => filters[t.key] && chips.push({ key: t.key, label: t.label }));
  return chips;
}

function removeChip(filters, key) {
  if (key.startsWith("spec:")) return { ...filters, specs: filters.specs.filter((c) => `spec:${c}` !== key) };
  return { ...filters, [key]: EMPTY_FILTERS[key] };
}

/** Какой фильтр снять, чтобы что-то нашлось (сервер считает relaxHints). */
const HINT_TO_KEYS = {
  specs: ["specs"],
  format: ["format"],
  city: ["city"],
  price: ["priceMax"],
  rating: ["ratingMin"],
  experience: ["experienceMin"],
  available: ["available"],
  nutrition: ["nutrition"],
  verified: ["verified"],
  withReviews: ["withReviews"],
  q: ["q"],
};

function FiltersForm({ filters, onChange, options, idPrefix }) {
  const set = (patch) => onChange({ ...filters, ...patch });
  // Редкие фильтры свёрнуты, пока ими не пользуются.
  const [moreOpen, setMoreOpen] = useState(() => Boolean(filters.ratingMin || filters.experienceMin || TOGGLES.some((t) => filters[t.key])));
  const toggleSpec = (code) =>
    set({ specs: filters.specs.includes(code) ? filters.specs.filter((c) => c !== code) : [...filters.specs, code] });
  return (
    <div className="mk-filters">
      <fieldset className="mk-filters__group">
        <legend>Цель</legend>
        <div className="mk-chips" role="group" aria-label="Цель">
          {(options?.specializations || []).map((s) => {
            const on = filters.specs.includes(s.code);
            return (
              <button
                key={s.code}
                type="button"
                className={`ui-raw mk-chip${on ? " is-on" : ""}`}
                aria-pressed={on}
                onClick={() => toggleSpec(s.code)}
              >
                {s.name}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="mk-filters__group">
        <legend>Формат</legend>
        <div className="mk-seg" role="radiogroup" aria-label="Формат">
          {[
            { value: "", label: "Любой" },
            { value: "online", label: "Онлайн" },
            { value: "offline", label: "Офлайн" },
          ].map((o) => (
            <button
              key={o.value || "any"}
              type="button"
              role="radio"
              aria-checked={filters.format === o.value}
              className={`ui-raw mk-seg__item${filters.format === o.value ? " is-on" : ""}`}
              onClick={() => set({ format: o.value })}
            >
              {o.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mk-filters__fields">
        <Field label="Город">
          <select id={`${idPrefix}-city`} value={filters.city} onChange={(e) => set({ city: e.target.value })}>
            <option value="">Любой</option>
            {(options?.cities || []).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Цена до, BYN в месяц">
          <input
            id={`${idPrefix}-price`}
            type="number"
            inputMode="decimal"
            min="0"
            value={filters.priceMax}
            onChange={(e) => set({ priceMax: e.target.value })}
          />
        </Field>
      </div>

      <details className="mk-more" open={moreOpen} onToggle={(e) => setMoreOpen(e.currentTarget.open)}>
        <summary>Ещё фильтры</summary>
        <div className="mk-filters__fields">
          <Field label="Рейтинг">
            <select id={`${idPrefix}-rating`} value={filters.ratingMin} onChange={(e) => set({ ratingMin: e.target.value })}>
              {RATING_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Опыт">
            <select id={`${idPrefix}-exp`} value={filters.experienceMin} onChange={(e) => set({ experienceMin: e.target.value })}>
              {EXPERIENCE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="mk-checks">
          {TOGGLES.map((t) => (
            <label key={t.key} className="mk-check">
              <input type="checkbox" checked={filters[t.key]} onChange={(e) => set({ [t.key]: e.target.checked })} />
              <span>{t.label}</span>
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}

function CoachRow({ coach, onOpen }) {
  const { rating } = coach;
  const about = coach.headline || coach.specializations.map((s) => s.name).join(", ");
  const place = coach.workFormat === "online" ? null : coach.city;
  const facts = [
    coach.isPromoted ? "Рекомендуем" : null,
    WORK_FORMAT_LABELS[coach.workFormat],
    place,
    coach.capacity?.isBusy ? "пока занят" : null,
  ].filter(Boolean);
  return (
    <li>
      <button type="button" className="ui-raw mk-row" onClick={() => onOpen(coach.id)}>
        <Avatar src={coach.photoUrl} name={coach.name} size={56} />
        <span className="mk-row__main">
          <span className="mk-row__name">{coach.name}</span>
          {about ? <span className="mk-row__about">{about}</span> : null}
          <span className="mk-muted">{facts.join(", ")}</span>
        </span>
        <span className="mk-row__side">
          {coach.priceFrom != null ? <span className="mk-row__price">от {formatMoney(coach.priceFrom)}</span> : null}
          {rating.count > 0 ? (
            <span className="mk-row__rating" aria-label={`Рейтинг ${formatRating(rating.average)}, ${countLabel(rating.count, "отзыв", "отзыва", "отзывов")}`}>
              <span className="mk-row__star" aria-hidden="true">★</span> {formatRating(rating.average)}
              <span className="mk-muted"> ({rating.count})</span>
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

/** Полоса «Мой тренер / мои заявки» над каталогом: следующий шаг по каждому сотрудничеству. */
function EngagementsStrip({ engagements, onOpenCoach, onPay, onCancel, onReview, onEnd, busyId }) {
  const visible = engagements.filter(
    (e) => ["requested", "pending_payment", "active", "paused"].includes(e.status) || (e.status === "completed" && e.canReview) || (e.status === "rejected" && Date.now() - new Date(e.endedAt).getTime() < 7 * 864e5)
  );
  if (!visible.length) return null;
  return (
    <section className="mk-section" aria-labelledby="mk-my-coach">
      <h2 className="mk-section__title" id="mk-my-coach">
        {visible.every((e) => ["active", "paused"].includes(e.status)) ? "Мой тренер" : "Мой тренер и заявки"}
      </h2>
      <ul className="mk-engagements">
        {visible.map((e) => (
          <li key={e.id} className="mk-engagement">
            <button type="button" className="ui-raw mk-engagement__who" onClick={() => onOpenCoach(e.coach.id)}>
              <Avatar src={e.coach.photoUrl} name={e.coach.name} size={44} />
              <span>
                <span className="mk-engagement__name">{e.coach.name}</span>
                <span className="mk-muted">
                  {e.offer.title}, {e.offer.price > 0 ? formatMoney(e.offer.price, e.offer.currency) : "без оплаты"}
                  {e.offer.billingPeriod === "month" && e.offer.price > 0 ? " / мес" : ""}
                </span>
              </span>
            </button>
            <div className="mk-engagement__state">
              <StatusBadge
                tone={
                  e.status === "active" ? "ok" : e.status === "rejected" ? "danger" : ["requested", "pending_payment"].includes(e.status) ? "warn" : "neutral"
                }
              >
                {e.statusLabel}
              </StatusBadge>
              {e.status === "active" && e.currentPeriodEnd ? (
                <span className="mk-muted">оплачено до {formatDateLongRu(e.currentPeriodEnd)}</span>
              ) : null}
              {e.status === "rejected" && e.coachResponse ? <span className="mk-muted">{e.coachResponse}</span> : null}
              {e.status === "pending_payment" && e.coachResponse ? <span className="mk-muted">Тренер: «{e.coachResponse}»</span> : null}
            </div>
            <div className="mk-engagement__actions">
              {e.status === "pending_payment" ? (
                <Button variant="primary" size="sm" loading={busyId === e.id} loadingText="Счёт…" onClick={() => onPay(e)}>
                  Оплатить {formatMoney(e.offer.price, e.offer.currency)}
                </Button>
              ) : null}
              {["requested", "pending_payment"].includes(e.status) ? (
                <Button variant="text" muted size="sm" onClick={() => onCancel(e)}>
                  Отменить заявку
                </Button>
              ) : null}
              {e.canReview || e.canEditReview ? (
                <Button variant={e.canReview ? "secondary" : "text"} size="sm" onClick={() => onReview(e)}>
                  {e.canEditReview ? "Изменить отзыв" : "Оставить отзыв"}
                </Button>
              ) : null}
              {["active", "paused"].includes(e.status) ? (
                <Button variant="text" muted size="sm" onClick={() => onEnd(e)}>
                  Завершить сотрудничество
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function CoachCatalogHub({ onEngagementChanged }) {
  const { toast, confirm } = useUi();
  const [options, setOptions] = useState(null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sort, setSort] = useState("recommended");
  const [result, setResult] = useState({ items: [], total: 0, relaxHints: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState(EMPTY_FILTERS);
  const [openCoachId, setOpenCoachId] = useState(null);
  const [engagements, setEngagements] = useState([]);
  const [reviewFor, setReviewFor] = useState(null);
  const [checkoutToken, setCheckoutToken] = useState("");
  const [payingId, setPayingId] = useState(null);
  const listScroll = useRef(0);
  const showSkeleton = useDelayedLoading(loading);

  const debouncedFilters = useDebounced(filters, 300);
  const query = useMemo(() => ({ ...debouncedFilters, sort }), [debouncedFilters, sort]);

  const loadEngagements = useCallback(async () => {
    try {
      setEngagements(await api.getMyEngagements());
    } catch {
      setEngagements([]);
    }
  }, []);

  useEffect(() => {
    api.getCatalogFilters().then(setOptions).catch(() => setOptions(null));
    loadEngagements();
  }, [loadEngagements]);

  const runSearch = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      setResult(await api.searchCatalog({
        ...query,
        // В фильтре рубли, в API копейки.
        priceMax: query.priceMax ? Math.round(Number(query.priceMax) * 100) : "",
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    runSearch();
  }, [runSearch]);

  const chips = appliedChips(filters, options);
  const activeCount = chips.length;

  useNativeBack(Boolean(openCoachId), () => closeCoach());

  function openCoach(id) {
    listScroll.current = window.scrollY;
    setOpenCoachId(id);
    window.scrollTo({ top: 0 });
  }
  function closeCoach() {
    setOpenCoachId(null);
    // Возврат сохраняет фильтры и позицию прокрутки (DESIGN_RULES.md, 8.1).
    requestAnimationFrame(() => window.scrollTo({ top: listScroll.current }));
  }

  async function changed() {
    await loadEngagements();
    onEngagementChanged?.();
  }

  async function pay(e) {
    try {
      setPayingId(e.id);
      const { checkoutToken: token } = await api.payEngagement(e.id);
      setCheckoutToken(token);
    } catch (err) {
      toast(err.message, { tone: "error" });
    } finally {
      setPayingId(null);
    }
  }

  async function cancel(e) {
    const ok = await confirm({
      title: `Отменить заявку тренеру ${e.coach.name}?`,
      text: "Тренер получит уведомление. Отправить заявку снова можно в любой момент.",
      confirmLabel: "Отменить заявку",
      cancelLabel: "Не отменять",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.cancelEngagement(e.id);
      toast("Заявка отменена");
      changed();
    } catch (err) {
      toast(err.message, { tone: "error" });
    }
  }

  async function end(e) {
    const ok = await confirm({
      title: `Завершить сотрудничество с ${e.coach.name}?`,
      text: "Тренер перестанет вести ваш план. Деньги за оставшиеся дни автоматически не возвращаются.",
      confirmLabel: "Завершить сотрудничество",
      danger: true,
    });
    if (!ok) return;
    try {
      const updated = await api.endEngagement(e.id);
      toast("Сотрудничество завершено");
      await changed();
      if (updated?.canReview) setReviewFor(updated);
    } catch (err) {
      toast(err.message, { tone: "error" });
    }
  }

  const strip = (
    <EngagementsStrip
      engagements={engagements}
      onOpenCoach={openCoach}
      onPay={pay}
      onCancel={cancel}
      onReview={setReviewFor}
      onEnd={end}
      busyId={payingId}
    />
  );

  const overlays = (
    <>
      <ReviewSheet engagement={reviewFor} onClose={() => setReviewFor(null)} onSaved={changed} />
      {checkoutToken ? (
        <MockCheckoutModal
          token={checkoutToken}
          onDone={() => {
            setCheckoutToken("");
            changed();
          }}
        />
      ) : null}
    </>
  );

  if (openCoachId) {
    return (
      <>
        <CoachProfileView
          coachId={openCoachId}
          onBack={closeCoach}
          onRequested={changed}
          onPay={pay}
          onReview={setReviewFor}
          payingId={payingId}
          engagementsVersion={engagements}
        />
        {overlays}
      </>
    );
  }

  return (
    <div className="mk-catalog">
      {strip}

      <section className="mk-catalog__results" aria-labelledby="mk-results-title">
        <div className="mk-search">
          <label className="ui-field-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <span className="visually-hidden">Поиск тренера</span>
            <input
              type="search"
              placeholder="Найти тренера"
              value={filters.q}
              onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
              enterKeyHint="search"
            />
          </label>
          <Button
            className="mk-search__filters-btn"
            variant="secondary"
            onClick={() => {
              setDraftFilters(filters);
              setFiltersOpen(true);
            }}
            aria-haspopup="dialog"
          >
            Фильтры{activeCount ? ` (${activeCount})` : ""}
          </Button>
        </div>

        {chips.length ? (
          <div className="mk-applied" aria-label="Применённые фильтры">
            {chips.map((c) => (
              <button key={c.key} type="button" className="ui-raw mk-chip mk-chip--applied" onClick={() => setFilters((f) => removeChip(f, c.key))}>
                {c.label}
                <span aria-hidden="true"> ×</span>
                <span className="visually-hidden">, убрать фильтр</span>
              </button>
            ))}
            <Button variant="text" size="sm" onClick={() => setFilters({ ...EMPTY_FILTERS, q: filters.q })}>
              Сбросить все
            </Button>
          </div>
        ) : null}

        <div className="mk-results-bar">
          <h2 className="mk-results-bar__count" id="mk-results-title" role="status">
            {loading && !result.items.length ? "Ищем тренеров…" : countLabel(result.total, "тренер", "тренера", "тренеров")}
          </h2>
          <label className="mk-sort">
            <span className="visually-hidden">Сортировка</span>
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              {(options?.sorts || [{ code: "recommended", name: "Рекомендуемые" }]).map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error ? (
          <EmptyState
            title="Каталог не загрузился"
            text={error}
            action={
              <Button variant="secondary" onClick={runSearch}>
                Повторить
              </Button>
            }
          />
        ) : showSkeleton && !result.items.length ? (
          <SkeletonList rows={4} label="Загрузка тренеров" />
        ) : result.items.length ? (
          <ul className={`mk-list${loading ? " is-refreshing" : ""}`}>
            {result.items.map((coach) => (
              <CoachRow key={coach.id} coach={coach} onOpen={openCoach} />
            ))}
          </ul>
        ) : !loading ? (
          <EmptyState
            title={activeCount || filters.q ? "Никого не нашлось" : "В каталоге пока нет тренеров"}
            text={
              result.relaxHints?.length
                ? `Если убрать фильтр «${result.relaxHints[0].label}», найдётся ${countLabel(result.relaxHints[0].count, "тренер", "тренера", "тренеров")}.`
                : activeCount || filters.q
                  ? "Попробуйте убрать часть фильтров."
                  : "Мы проверяем первые карточки. Загляните позже."
            }
            action={
              result.relaxHints?.length ? (
                <Button
                  variant="secondary"
                  onClick={() =>
                    setFilters((f) => {
                      const next = { ...f };
                      (HINT_TO_KEYS[result.relaxHints[0].filter] || []).forEach((k) => {
                        next[k] = EMPTY_FILTERS[k];
                      });
                      return next;
                    })
                  }
                >
                  Убрать фильтр «{result.relaxHints[0].label}»
                </Button>
              ) : null
            }
          />
        ) : null}
      </section>

      <Sheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Фильтры"
        footer={
          <div className="mk-sheet-actions">
            <Button variant="secondary" onClick={() => setDraftFilters({ ...EMPTY_FILTERS, q: filters.q })}>
              Сбросить
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setFilters(draftFilters);
                setFiltersOpen(false);
              }}
            >
              Показать тренеров
            </Button>
          </div>
        }
      >
        <FiltersForm filters={draftFilters} onChange={setDraftFilters} options={options} idPrefix="mk-sheet" />
      </Sheet>
      {overlays}
    </div>
  );
}
