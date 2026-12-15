import React, { useState } from "react";
import ReactDOM from "react-dom/client";
import "./styles.css";
import "./theme-accmate.css";
import "./styles/ui.css";
import {
  Avatar,
  Button,
  EmptyState,
  ListRow,
  Sheet,
  SkeletonList,
  StatusBadge,
  UiProvider,
  useUi,
} from "./components/ui";
import { IconHome } from "./components/Icons";

/*
 * Витрина общих компонентов (DESIGN_RULES.md, раздел 7). Только для разработки:
 * проверить вид и поведение на 320–1280 px без входа в приложение и без бэкенда.
 */

function Section({ title, children }) {
  return (
    <section className="preview-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

const CLIENTS = [
  { id: 1, name: "Анна Силова", goal: "Снижение веса", meta: "Последняя тренировка вчера", status: ["ok", "Активно"] },
  { id: 2, name: "Игорь Бегов", goal: "Первый полумарафон", meta: "Новая заявка, 14 декабря", status: ["warn", "Заявка"] },
  { id: 3, name: "Кира Клиентова", goal: "Сила", meta: "Пропустила 2 тренировки", status: ["danger", "Пропуски"] },
];

function Preview() {
  const { confirm, toast } = useUi();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [weight, setWeight] = useState("72.5");
  const [clients, setClients] = useState(CLIENTS);
  const [loadingDemo, setLoadingDemo] = useState(false);

  async function save() {
    setSaving(true);
    await new Promise((r) => setTimeout(r, 1200));
    setSaving(false);
    toast("Изменения сохранены");
  }

  function removeClient(client) {
    const before = clients;
    setClients((list) => list.filter((c) => c.id !== client.id));
    toast(`${client.name} убрана из списка`, { action: { label: "Отменить", onClick: () => setClients(before) } });
  }

  async function block() {
    const ok = await confirm({
      title: "Заблокировать карточку Анны Силовой?",
      text: "Карточка пропадёт из каталога, клиенты не смогут оставить заявку.",
      confirmLabel: "Заблокировать",
      danger: true,
    });
    toast(ok ? "Карточка заблокирована" : "Действие отменено");
  }

  return (
    <main className="preview">
      <h1>Витрина компонентов</h1>
      <p className="muted">DESIGN_RULES.md, раздел 7. Проверяйте на 320, 375, 414, 768 и 1280 px.</p>

      <Section title="Кнопки">
        <div className="preview-row">
          <Button variant="primary" loading={saving} loadingText="Сохранение…" onClick={save}>
            Сохранить изменения
          </Button>
          <Button variant="secondary">Отмена</Button>
          <Button variant="danger" onClick={block}>
            Заблокировать
          </Button>
        </div>
        <div className="preview-row">
          <Button variant="text">Показать все</Button>
          <Button variant="text" muted>
            Удалить
          </Button>
          <Button variant="icon" aria-label="Главная">
            <IconHome size={22} />
          </Button>
          <Button variant="primary" size="sm">
            Маленькая
          </Button>
          <Button variant="primary" disabled>
            Недоступна
          </Button>
        </div>
        <Button variant="primary" block onClick={() => setSheetOpen(true)}>
          Добавить замер
        </Button>
      </Section>

      <Section title="Статусы">
        <div className="preview-row">
          <StatusBadge tone="neutral">Черновик</StatusBadge>
          <StatusBadge tone="warn">На проверке</StatusBadge>
          <StatusBadge tone="ok">Одобрена</StatusBadge>
          <StatusBadge tone="danger">Отклонена</StatusBadge>
        </div>
      </Section>

      <Section title="Строки списка">
        {clients.length ? (
          <ul className="ui-list">
            {clients.map((c) => (
              <li key={c.id}>
                <ListRow
                  leading={<Avatar name={c.name} />}
                  title={c.name}
                  subtitle={c.goal}
                  meta={c.meta}
                  trailing={<StatusBadge tone={c.status[0]}>{c.status[1]}</StatusBadge>}
                  onClick={() => removeClient(c)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<IconHome size={32} />}
            title="Клиентов пока нет"
            text="Они появятся, когда карточку одобрят и вы оформите размещение в каталоге."
            action={
              <Button variant="primary" onClick={() => setClients(CLIENTS)}>
                Вернуть демо-список
              </Button>
            }
          />
        )}
        <p className="muted">Нажмите на строку: она исчезнет, появится уведомление с кнопкой «Отменить».</p>
      </Section>

      <Section title="Загрузка">
        <Button variant="secondary" onClick={() => setLoadingDemo((v) => !v)}>
          {loadingDemo ? "Скрыть скелетон" : "Показать скелетон"}
        </Button>
        {loadingDemo ? <SkeletonList rows={3} /> : null}
      </Section>

      <Section title="Уведомления">
        <div className="preview-row">
          <Button variant="secondary" onClick={() => toast("Сохранено")}>
            Успех
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              toast("Не удалось сохранить: нет подключения", {
                tone: "error",
                action: { label: "Повторить", onClick: () => toast("Сохранено") },
              })
            }
          >
            Ошибка
          </Button>
        </div>
      </Section>

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Новый замер"
        footer={
          <Button
            variant="primary"
            block
            onClick={() => {
              setSheetOpen(false);
              toast(`Замер ${weight} кг добавлен`);
            }}
          >
            Добавить замер
          </Button>
        }
      >
        <label className="form-field">
          <span>Вес, кг</span>
          <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
        </label>
      </Sheet>
    </main>
  );
}

const style = document.createElement("style");
style.textContent = `
  .preview { max-width: 720px; margin: 0 auto; padding: var(--space-4) 16px calc(var(--bottom-nav-h) + 80px); display: flex; flex-direction: column; gap: var(--space-5); }
  .preview h1 { margin: 0; font-size: var(--text-xl); }
  .preview-section { display: flex; flex-direction: column; gap: var(--space-3); }
  .preview-section h2 { margin: 0; font-size: var(--text-lg); }
  .preview-row { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
`;
document.head.appendChild(style);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <UiProvider>
      <Preview />
    </UiProvider>
  </React.StrictMode>
);
