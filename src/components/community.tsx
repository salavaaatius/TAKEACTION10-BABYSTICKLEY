import { notFound } from "next/navigation";
import { z } from "zod";
import {
  ArrowLeft,
  Check,
  ThumbsUp,
  ChevronRight,
  ChevronLeft,
  Ellipsis,
  Plus,
} from "lucide-react";
import { rows, one } from "@/server/db";
import {
  type Context,
  type Row,
  Avatar,
  Progress,
  Mark,
  stamp,
  Pager,
  pageOf,
  url,
  Switch,
  SearchBox,
  TopicList,
} from "./common";
import { Action, Modal, NewTopic } from "./forms";
import { status, daysLabel } from "@/lib/rules.mjs";
import { directions } from "@/lib/experience.mjs";

function Tools({ ctx, item, kind }: { ctx: Context; item: Row; kind: string }) {
  const { user } = ctx;
  if (!user) return null;
  const own = user.id === item.uid,
    id = item.id,
    topic = kind === "topics";
  return (
    <Modal
      label={<Ellipsis size={19} />}
      variant="icon"
      title="Действия с записью"
      heading="Действия с записью"
    >
      {own && (
        <Action data={{ action: "edit", kind, id }} submit="Сохранить">
          {topic && (
            <label>
              Заголовок
              <input
                required
                name="title"
                defaultValue={item.title}
                maxLength={130}
              />
            </label>
          )}
          <label>
            Текст
            <textarea
              name="body"
              required
              defaultValue={item.body}
              maxLength={kind === "notes" || kind === "comments" ? 1200 : 4000}
            />
          </label>
        </Action>
      )}
      {own || user.admin ? (
        <Action
          data={{ action: "remove", kind, id }}
          submit={own ? "Удалить" : "Скрыть публикацию"}
          variant="btn danger"
          danger
        />
      ) : (
        <Action data={{ action: "report", kind, id }} submit="Отправить жалобу">
          <label>
            Причина жалобы
            <textarea name="reason" maxLength={500} required />
          </label>
        </Action>
      )}
    </Modal>
  );
}
function Message({
  ctx,
  item,
  kind,
}: {
  ctx: Context;
  item: Row;
  kind: string;
}) {
  return (
    <article className="message">
      <div className="between">
        <div className="person">
          <Avatar uid={item.uid} name={item.name} />
          <div>
            <strong>{item.name}</strong>
            <small>{stamp(item.created)}</small>
          </div>
        </div>
        <Tools ctx={ctx} item={item} kind={kind} />
      </div>
      {item.body && <p className="prose">{item.body}</p>}
    </article>
  );
}
export async function Forum({ ctx, id }: { ctx: Context; id?: string }) {
  const { user, q } = ctx;
  if (id) {
    if (!z.uuid().safeParse(id).success) notFound();
    const t = await one("select * from discussions where id=$1", [id]);
    if (!t) notFound();
    const page = q.last ? Math.max(1, Math.ceil(t.replies / 20)) : pageOf(q);
    const posts = await rows(
      "select p.*,u.name from posts p join members u on p.uid=u.id where p.topic=$1 and not hidden order by p.created,p.id limit 20 offset $2",
      [id, (page - 1) * 20],
    );
    return (
      <div className="reading">
        <a href="/forum" className="back">
          <ArrowLeft />
          Все обсуждения
        </a>
        <section className="panel pad">
          <div className="eyebrow">{t.section}</div>
          <h1>{t.title}</h1>
          <Message item={t} kind="topics" ctx={ctx} />
          <h2>Ответы · {t.replies}</h2>
          {posts.map((p) => (
            <Message item={p} ctx={ctx} kind="posts" key={p.id} />
          ))}
          <Pager ctx={ctx} total={t.replies} page={page} size={20} />
          <div id="end">
            {user ? (
              <Action data={{ action: "reply", id }} submit="Ответить">
                <label>
                  Ваш ответ
                  <textarea name="body" maxLength={4000} required />
                </label>
              </Action>
            ) : (
              <a href={"/login?next=/forum/" + id}>Войдите, чтобы ответить</a>
            )}
          </div>
        </section>
      </div>
    );
  }
  const categories = await rows<{ title: string; id: number }>(
    "select * from categories order by id",
  );
  const page = pageOf(q),
    cat = categories.find((c) => String(c.id) === q.cat);
  const args = [(q.s || "").trim().slice(0, 100), cat?.id ?? null];
  const where =
    " from discussions where strpos(lower((title||' '||body) collate pg_unicode_fast),lower($1 collate pg_unicode_fast))>0 and ($2::int is null or category=$2)";
  const list = await rows(
    "select *" +
      where +
      " order by " +
      (q.sort === "new" ? "created" : "activity") +
      " desc,id limit 12 offset $3",
    [...args, (page - 1) * 12],
  );
  const total = await one("select count(*) as n" + where, args);
  return (
    <div className="reading">
      <div className="pageTitle between">
        <h1>Форум</h1>
        {user ? (
          <NewTopic categories={categories} />
        ) : (
          <a href="/login?next=/forum" className="btn">
            <Plus size={18} />
            Новая тема
          </a>
        )}
      </div>
      <div className="pills">
        {[{ id: 0, title: "Все темы" }, ...categories].map((c) => (
          <a
            key={c.id}
            href={url("/forum", q, { cat: c.id ? String(c.id) : "" })}
            className={(cat?.id ?? 0) === c.id ? "selected" : ""}
          >
            {c.title}
          </a>
        ))}
      </div>
      <div className="panel forum">
        <div className="between titleBar">
          <Switch
            ctx={ctx}
            options={[
              ["active", "Активные"],
              ["new", "Новые"],
            ]}
          />
          <SearchBox ctx={ctx} placeholder="Поиск по темам" />
        </div>
        <TopicList topics={list} />
        <Pager ctx={ctx} total={total!.n} page={page} />
      </div>
    </div>
  );
}
function Timeline({
  g,
  ctx,
  days,
}: {
  g: Row;
  ctx: Context;
  days: Set<number>;
}) {
  const size = 35;
  const page = Math.max(
    0,
    Math.min(
      Math.floor((g.days - 1) / size),
      ctx.q.range
        ? parseInt(ctx.q.range) || 0
        : Math.floor((g.today - 1) / size),
    ),
  );
  const start = page * size + 1,
    end = Math.min(g.days, start + size - 1);
  return (
    <>
      <div className="between">
        <h2>Дневник</h2>
        <div className="range">
          {page > 0 && (
            <a
              aria-label="Раньше"
              href={url(ctx.path, ctx.q, { range: String(page - 1) })}
            >
              <ChevronLeft size={18} />
            </a>
          )}
          {start}–{end} из {g.days}
          {g.days > end && (
            <a
              aria-label="Позже"
              href={url(ctx.path, ctx.q, { range: String(page + 1) })}
            >
              <ChevronRight size={18} />
            </a>
          )}
        </div>
      </div>
      <div className="timeline">
        {Array.from({ length: end - start + 1 }, (_, i) => {
          const day = start + i,
            label = status(day, g.today, g.first_day, days.has(day));
          return (
            <span
              key={day}
              title={"День " + day + " · " + label}
              aria-label={"День " + day + " · " + label}
              data-state={label}
            >
              {day}
              {days.has(day) && <Check size={12} />}
            </span>
          );
        })}
      </div>
      <div className="legend">
        <span>Выполнено</span>
        <span>Сегодня</span>
        <span>Пропущено</span>
        <span>Впереди</span>
        {g.first_day > 1 && <span>До вступления</span>}
      </div>
    </>
  );
}
export async function Profile({ ctx, id }: { ctx: Context; id: string }) {
  if (!z.uuid().safeParse(id).success) notFound();
  const { user } = ctx;
  const g = await one(
    "select p.*,g.direction,b.rank,b.vrank from profiles p join goals g using(id) left join board b using(id) where p.id=$1 and (p.public or p.uid=$2)",
    [id, user?.id ?? null],
  );
  if (!g) notFound();
  const mine = g.uid === user?.id;
  const marks = await rows("select day from checkins where goal=$1", [id]);
  const page = pageOf(ctx.q);
  const notes = await rows(
    "select n.id,n.body,n.photo is not null as photo,c.day,c.created,count(*) over() as total from notes n join checkins c on n.id=c.id where c.goal=$1 and not n.hidden order by c.day desc limit 10 offset $2",
    [id, (page - 1) * 10],
  );
  const comments = await rows(
    "select c.*,m.name from comments c join members m on m.id=c.uid where not c.hidden and note=any($1::uuid[]) order by c.created",
    [notes.map((n) => n.id)],
  );
  const vote =
    user &&
    (await one(
      "select goal from votes where voter=$1 and voted_on=(now() at time zone 'UTC')::date",
      [user.id],
    ));
  const returnTo = "/login?next=/p/" + id;
  return (
    <div className="reading">
      <a href="/feed" className="back">
        <ArrowLeft />
        Участники
      </a>
      <section className="panel pad profile">
        <div className="between">
          <div className="person">
            <Avatar uid={g.uid} name={g.name} />
            <div>
              <strong>{g.name}</strong>
              <small>
                С{" "}
                {new Date(g.joined).toLocaleDateString("ru-RU", {
                  timeZone: g.zone,
                })}{" "}
                · {g.zone} · {directions[g.direction as keyof typeof directions]}
              </small>
            </div>
          </div>
          {g.rank && <span className="tag">№ {g.rank} в рейтинге</span>}
        </div>
        <h1>{g.title}</h1>
        <p>Ежедневный шаг · {g.step}</p>
        <Progress g={g} />
        <div className="between">
          {mine ? (
            <Mark g={g} />
          ) : (
            <span className="muted">
              {g.archived || g.today > g.days
                ? "Завершено"
                : g.active
                  ? "Сегодня выполнено"
                  : "День " + g.today + " из " + g.days}
            </span>
          )}
          {g.voting &&
            (!mine && g.active && !g.archived && vote?.goal !== id ? (
              user ? (
                <Action
                  data={{ action: "vote", id, day: g.today }}
                  inline
                  variant="btn light"
                  submit={
                    <>
                      <ThumbsUp size={16} />
                      {vote ? "Перенести голос" : "Поддержать"} · {g.votes}
                    </>
                  }
                />
              ) : (
                <a className="btn light" href={returnTo}>
                  Войти и поддержать · {g.votes}
                </a>
              )
            ) : (
              <span className="score">
                <ThumbsUp size={16} />
                {vote?.goal === id ? "Ваш голос учтён · " : ""}
                {g.votes}
              </span>
            ))}
        </div>
        <hr />
        <Timeline g={g} ctx={ctx} days={new Set(marks.map((m) => m.day))} />
        {mine && !g.archived && (
          <details>
            <summary>Завершить цель</summary>
            <p>
              Записи останутся в дневнике. Цель покинет рейтинг, и вы сможете
              создать новую. Возобновить эту цель нельзя.
            </p>
            <Action
              data={{ action: "archive", id }}
              danger
              submit="Перенести в архив"
              variant="btn danger"
            />
          </details>
        )}
      </section>
      <h2 className="sub">Заметки</h2>
      {notes.map((n) => (
        <section className="panel pad note" key={n.id}>
          <div className="between">
            <b>
              День {n.day} · {stamp(n.created)}
            </b>
            <Tools ctx={ctx} kind="notes" item={{ ...n, uid: g.uid }} />
          </div>
          <p className="prose">{n.body}</p>
          {n.photo && g.public && (
            <img
              className="photo"
              src={"/api/photos/" + n.id}
              alt={"Фото за день " + n.day}
            />
          )}
          {comments
            .filter((c) => c.note === n.id)
            .map((c) => (
              <Message key={c.id} item={c} kind="comments" ctx={ctx} />
            ))}
          {g.public &&
            (user ? (
              <Action
                data={{ action: "comment", id: n.id }}
                submit="Комментировать"
                variant="btn light"
              >
                <label>
                  Комментарий
                  <input required name="body" maxLength={1200} />
                </label>
              </Action>
            ) : (
              <a href={returnTo}>Войти и прокомментировать</a>
            ))}
        </section>
      ))}
      {!notes.length && (
        <p className="empty panel">
          Здесь появятся заметки к ежедневным отметкам.
        </p>
      )}
      <Pager ctx={ctx} page={page} total={notes[0]?.total || 0} size={10} />
    </div>
  );
}
