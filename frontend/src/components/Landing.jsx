import { Button } from "./ui";
import "../styles/landing.css";

/*
 * Лендинг. Продаём конкретикой: что клиент получит и почему тренеру можно верить.
 * Без лозунгов, выдуманных цифр и иконок у каждого пункта (DESIGN_RULES.md, раздел 3).
 */

const STEPS = [
  {
    title: "Выберите тренера",
    text: "Фильтры по цели, формату, городу, цене и опыту. Сортировка по рейтингу, отзывам или цене.",
  },
  {
    title: "Отправьте заявку",
    text: "Выберите тариф и коротко напишите о цели. Тренер ответит в приложении — уведомление придёт сразу.",
  },
  {
    title: "Оплатите месяц",
    text: "Оплата только после того, как тренер принял заявку. Деньги получает тренер, сервис для вас бесплатный.",
  },
  {
    title: "Тренируйтесь по плану",
    text: "Тренер расписывает неделю по дням, вы отмечаете подходы и вес. Он видит результат и меняет нагрузку.",
  },
];

const FEATURES = [
  { title: "План по дням", text: "Упражнения, подходы, повторы, вес и отдых — тренер расписывает, вы выполняете." },
  { title: "Тренировка с таймером", text: "Идёте по упражнениям, таймер считает отдых, фактический вес сохраняется." },
  { title: "Прогресс", text: "Вес и обхваты на графиках, рекорды и объём тренировок — и вам, и тренеру." },
  { title: "Питание", text: "Дневник блюд и калорий, если питание входит в тариф тренера." },
  { title: "Чат с тренером", text: "Вопросы по технике и плану — рядом с самим планом, если чат входит в тариф тренера." },
  { title: "Телефон и браузер", text: "Приложение для Android и веб-версия с теми же данными." },
];

const COACH_POINTS = [
  {
    title: "Клиенты приходят с целью",
    text: "В заявке — выбранный тариф и что человек хочет получить. Вы принимаете или отказываете с причиной.",
  },
  {
    title: "Свои тарифы",
    text: "До 6 тарифов: цена, срок, что входит — план, питание, чат. Деньги клиента идут вам.",
  },
  {
    title: "Рейтинг, который не подделать",
    text: "Отзывы оставляют только ваши клиенты. На каждый можно ответить публично.",
  },
  {
    title: "Работа в одном окне",
    text: "Планы по дням, выполнение, замеры, чат и заметки по каждому клиенту.",
  },
];

function Wordmark() {
  return (
    <span className="landing-wordmark">
      fitnes <em>guru</em>
    </span>
  );
}

/** Пример карточки из каталога — так тренер выглядит для клиента. */
function CatalogPreview() {
  return (
    <figure className="landing-preview" aria-label="Карточка тренера в каталоге">
      <div className="landing-preview__chips" aria-hidden="true">
        <span className="is-on">Похудение</span>
        <span>Онлайн</span>
        <span>до 60 BYN</span>
      </div>
      <div className="landing-preview__card" aria-hidden="true">
        <div className="landing-preview__head">
          <span className="landing-preview__avatar">АК</span>
          <span>
            <b>Анна К.</b>
            <small>Онлайн, опыт 6 лет</small>
          </span>
        </div>
        <p className="landing-preview__about">Снижение веса без жёстких диет. План на неделю и разбор техники по видео.</p>
        <div className="landing-preview__price">
          <span>
            от <b>45 BYN</b> / мес
          </span>
          <span className="landing-preview__btn">Подробнее</span>
        </div>
      </div>
    </figure>
  );
}

export default function Landing({ onRegister, onLogin }) {
  return (
    <div className="landing">
      <header className="landing-header">
        <a className="landing-brand" href="/" aria-label="Fitnes Guru — на главную">
          <img src="/logo-fitnes-guru.jpg" alt="" width="40" height="40" />
          <Wordmark />
        </a>
        <nav className="landing-header__nav" aria-label="Разделы">
          <a href="#landing-how">Как это работает</a>
          <a href="#landing-coach">Тренерам</a>
        </nav>
        <Button variant="text" onClick={onLogin}>
          Войти
        </Button>
      </header>

      <main id="main-content">
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-hero__text">
            <img className="landing-hero__logo" src="/logo-fitnes-guru.jpg" alt="Логотип Fitnes Guru" width="72" height="72" />
            <h1 id="landing-title">Найдите тренера, который видит каждую вашу тренировку</h1>
            <p className="landing-lead">
              Сравните тренеров по цели, цене и отзывам реальных клиентов. Выбранный тренер составит план на неделю,
              увидит, что вы сделали, и поправит нагрузку — без таблиц и голосовых в мессенджере.
            </p>
            <div className="landing-cta">
              <Button variant="primary" onClick={() => onRegister("client")}>
                Подобрать тренера
              </Button>
              <Button variant="secondary" onClick={onLogin}>
                Войти
              </Button>
            </div>
          </div>
          <CatalogPreview />
        </section>

        <section className="landing-section" aria-labelledby="landing-how">
          <h2 id="landing-how">Как это работает</h2>
          <ol className="landing-steps">
            {STEPS.map((s) => (
              <li key={s.title}>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="landing-section" aria-labelledby="landing-features">
          <h2 id="landing-features">Что будет в приложении после выбора тренера</h2>
          <dl className="landing-features">
            {FEATURES.map((f) => (
              <div key={f.title}>
                <dt>{f.title}</dt>
                <dd>{f.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="landing-section landing-coach" aria-labelledby="landing-coach">
          <h2 id="landing-coach">Тренерам: клиенты из каталога, а не из сторис</h2>
          <p className="landing-lead">
            Заполните карточку, пройдите проверку и задайте свои тарифы. Клиенты находят вас по фильтрам и пишут
            заявку сами. Размещение в каталоге — 30 BYN за 30 дней.
          </p>
          <dl className="landing-features landing-features--two">
            {COACH_POINTS.map((f) => (
              <div key={f.title}>
                <dt>{f.title}</dt>
                <dd>{f.text}</dd>
              </div>
            ))}
          </dl>
          <div className="landing-cta">
            <Button variant="secondary" onClick={() => onRegister("coach")}>
              Стать тренером в каталоге
            </Button>
          </div>
        </section>

        <section className="landing-final" aria-labelledby="landing-final">
          <div>
            <h2 id="landing-final">Посмотрите тренеров — это бесплатно</h2>
            <p>Регистрация занимает минуту: имя, email и пароль.</p>
          </div>
          <Button variant="primary" onClick={() => onRegister("client")}>
            Подобрать тренера
          </Button>
        </section>
      </main>

      <footer className="landing-footer">
        <span className="landing-footer__brand">
          <img src="/logo-fitnes-guru.jpg" alt="" width="24" height="24" />
          © 2026 Fitnes Guru
        </span>
        <button type="button" className="ui-raw landing-footer__link" onClick={onLogin}>
          Войти
        </button>
      </footer>
    </div>
  );
}
