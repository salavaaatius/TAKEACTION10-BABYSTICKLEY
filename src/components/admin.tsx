import { Action, Modal } from "./forms";
import { rows } from "@/server/db";
import { type Row, stamp } from "./common";
function EventForm({ item }: { item?: Row }) {
  return (
    <Modal
      heading="Событие"
      label={item ? "Настроить" : "Новое событие"}
      variant={item ? "btn light" : "btn"}
    >
      <Action data={{ action: "event", id: item?.id }} submit="Сохранить">
        <label>
          Название
          <input
            name="title"
            defaultValue={item?.title}
            maxLength={110}
            required
          />
        </label>
        <label>
          Первый день
          <input
            type="date"
            name="starts"
            defaultValue={item?.start_text}
            required
          />
        </label>
        <label>
          Срок в днях
          <input
            type="number"
            min={1}
            name="days"
            defaultValue={item?.days}
            required
          />
        </label>
        <label>
          Закрытие регистрации (включительно)
          <input
            type="date"
            name="closes"
            defaultValue={item?.close_text}
            required
          />
        </label>
        <label>
          Часовой пояс
          <input
            name="zone"
            defaultValue={item?.zone || "Europe/Moscow"}
            required
          />
        </label>
        {Object.entries({
          public: "Публичное",
          open: "Открытая регистрация",
          voting: "Голоса",
          images: "Фото",
        }).map(([key, title]) => (
          <label key={key} className="check">
            <input
              name={key}
              type="checkbox"
              defaultChecked={item ? item[key] : key !== "images"}
            />
            {title}
          </label>
        ))}
      </Action>
    </Modal>
  );
}
export async function Admin() {
  const events = await rows(
    "select *,starts::text start_text,closes::text close_text from schedule order by starts desc",
  );
  const members = await rows(
    'select u.id,u.name,u.email,b.uid is not null as blocked from "user" u left join blocked b on u.id=b.uid order by name',
  );
  const reports =
    await rows(`select r.*, coalesce(p.body,t.body,n.body,c.body) as body,
 coalesce(p.topic,t.id) as topic,k.goal from reports r left join posts p on p.id=r.target
 left join topics t on t.id=r.target left join comments c on c.id=r.target
 left join notes n on n.id=r.target left join checkins k on k.id=coalesce(c.note,n.id)
 where not r.resolved order by r.created`);
  const log = await rows(
    'select a.*,u.name from audit a join "user" u on a.uid=u.id order by a.id desc limit 100',
  );
  return (
    <div className="reading admin">
      <h1>Управление</h1>
      <section className="panel pad">
        <h2>Жалобы · {reports.length}</h2>
        {reports.map((r) => (
          <article key={r.id}>
            <p>{r.reason}</p>
            <p className="muted">{r.body}</p>
            <div className="between">
              <a href={r.topic ? "/forum/" + r.topic : "/p/" + r.goal}>
                Посмотреть
              </a>
              <Action
                inline
                danger
                data={{ action: "remove", id: r.target, kind: r.kind }}
                variant="btn danger"
                submit="Скрыть"
              />
              <Action
                inline
                data={{ action: "resolve", id: r.id }}
                submit="Закрыть жалобу"
              />
            </div>
          </article>
        ))}
      </section>
      <section className="panel pad">
        <div className="between">
          <h2>События</h2>
          <EventForm />
        </div>
        {events.map((e) => (
          <article key={e.id} className="between">
            <span>
              {e.title} ·{" "}
              {e.today < 1
                ? "Ожидает"
                : e.today > e.days
                  ? "Завершено"
                  : "День " + e.today + " из " + e.days}
            </span>
            <EventForm item={e} />
          </article>
        ))}
        <Action data={{ action: "category" }} submit="Добавить категорию">
          <label>
            Новая категория форума
            <input name="title" maxLength={50} required />
          </label>
        </Action>
      </section>
      <section className="panel pad">
        <h2>Пользователи</h2>
        {members.map((m) => (
          <article key={m.id} className="between">
            <div>
              {m.name}
              <small>{m.email}</small>
            </div>
            <Action
              inline
              danger
              variant="btn light"
              data={{ action: "block", uid: m.id, block: !m.blocked }}
              submit={m.blocked ? "Разблокировать" : "Заблокировать"}
            />
          </article>
        ))}
      </section>
      <section className="panel pad">
        <h2>Последние действия</h2>
        {log.map((l) => (
          <article key={l.id}>
            {stamp(l.created)} · {l.name} · {l.action} · {l.target}
          </article>
        ))}
      </section>
    </div>
  );
}
