import {
  ArrowUpRight,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Search,
  LayoutGrid,
  UsersRound,
  MessagesSquare,
  Trophy,
  Plus,
  Medal,
  Check,
  ChartNoAxesColumnIncreasing,
  MessageCircle,
  ThumbsUp,
  BookOpen,
} from "lucide-react";
import { one, rows } from "@/server/db";
import type { Viewer } from "@/server/auth";
import { CheckIn, Notices } from "./forms";
import { percent, daysLabel } from "@/lib/rules.mjs";
export type Params = Record<string, string>;
export type Row = Record<string, any>;
export type Context = { user: Viewer; q: Params; local: boolean; path: string };
export const pageOf = (q: Params) =>
  Math.min(10000000, Math.max(1, parseInt(q.page) || 1));
export function url(path: string, q: Params, patch: Params = {}) {
  const params = new URLSearchParams({ ...q, page: "1", ...patch });
  for (const [k, v] of [...params])
    if (!v || k === "last" || (k === "page" && v === "1")) params.delete(k);
  return path + (params.size ? "?" + params : "");
}
export function Pager({
  ctx,
  page,
  total,
  size = 12,
}: {
  ctx: Context;
  page: number;
  total: number;
  size?: number;
}) {
  const last = Math.max(1, Math.ceil(total / size));
  if (last === 1 && page === 1) return null;
  return (
    <nav className="pager">
      {page > 1 && (
        <a
          aria-label="Назад"
          href={url(ctx.path, ctx.q, { page: String(page - 1) })}
        >
          <ChevronLeft />
        </a>
      )}{" "}
      {page} / {last}{" "}
      {page < last && (
        <a
          aria-label="Далее"
          href={url(ctx.path, ctx.q, { page: String(page + 1) })}
        >
          <ChevronRight />
        </a>
      )}
    </nav>
  );
}
export function SearchBox({
  ctx,
  placeholder = "Поиск по имени",
}: {
  ctx: Context;
  placeholder?: string;
}) {
  return (
    <form className="search" action={ctx.path}>
      {["sort", "cat"].map(
        (k) =>
          ctx.q[k] && <input type="hidden" name={k} key={k} value={ctx.q[k]} />,
      )}
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        name="s"
        defaultValue={ctx.q.s}
        maxLength={100}
        type="search"
      />
      <button className="icon" aria-label="Найти">
        <Search size={18} />
      </button>
    </form>
  );
}
export function Avatar({ uid, name }: { uid: string; name: string }) {
  const sample = /^sample-\d+$/.test(uid);
  const i = sample
    ? Number(uid.slice(7))
    : [...uid].reduce((n, c) => n + c.charCodeAt(0), 0) % 9;
  const bg = [
    "#ffbb90",
    "#9ed2fc",
    "#d0bafd",
    "#b1e6d9",
    "#ffd777",
    "#ffd0c7",
    "#abbdfd",
    "#ffe499",
    "#bad9e7",
  ][i % 9];
  if (!sample)
    return (
      <span className="avatar" style={{ background: bg }}>
        {name
          .split(/\s+/)
          .slice(0, 2)
          .map((s) => s[0])
          .join("")
          .toUpperCase()}
      </span>
    );
  const hair = [
    "#4b231e",
    "#222442",
    "#e26937",
    "#273147",
    "#643222",
    "#362120",
    "#231925",
    "#98512b",
    "#322225",
  ][i];
  const skin = ["#ffe2c6", "#f1b287", "#ffe2d5", "#c1825e", "#ffca99"][i % 5];
  const long = [0, 2, 4, 6, 8].includes(i);
  return (
    <svg
      className="avatar"
      viewBox="0 0 48 48"
      aria-hidden="true"
      style={{ background: bg }}
    >
      {long && (
        <>
          <path d="M7 39Q8 14 14 10C27 1 39 13 39 27L42 39Z" fill={hair} />
          {i % 4 === 0 && <circle cx="27" cy="10" r="8" fill={hair} />}
        </>
      )}
      <path
        d="M6 48Q9 35 24 35T42 48"
        fill={["#214add", "#2a3356", "#fff9ec", "#fff", "#272438"][i % 5]}
      />
      <path fill={skin} d="M20 31v7q5 5 9-1v-8" />
      <path fill="#aa634d" d="M20 31v5l9-4v-3" />
      <ellipse cx="24" cy="20" rx="13" ry="14" fill={hair} />
      <path
        fill={skin}
        d="M14 20Q9 19 12 25L15 26Q19 37 29 33Q35 31 35 19L32 14 23 12 15 16Z"
      />
      <path
        fill={hair}
        d={
          long
            ? "M13 21Q19 20 24 12Q30 18 36 18L32 10 20 8 13 14Z"
            : "M13 20L16 23 17 16Q37 17 36 8L24 9Q14 5 13 20Z"
        }
      />
      <g fill="#292031">
        <circle cx="22" cy="22" r="1.15" />
        <circle cx="31" cy="22" r="1.15" />
      </g>
      <path
        d="M24 28q3 2 5-1"
        stroke="#783127"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      {i % 3 === 1 && (
        <g fill="none" stroke="#202234" strokeWidth="1.25">
          <circle cx="21" cy="22" r="4" />
          <circle cx="32" cy="22" r="4" />
          <path d="M25 21h3m-11 0-5-1" />
        </g>
      )}
      {i === 3 && (
        <path d="M11 19 9 10Q19 0 34 10l2 5 9 3H20Z" fill="#293dcb" />
      )}
    </svg>
  );
}
const nav = [
  ["/", "Обзор", LayoutGrid],
  ["/feed", "Участники", UsersRound],
  ["/leaderboard", "Рейтинг", Trophy],
  ["/forum", "Форум", MessagesSquare],
] as const;
export function Header({ ctx }: { ctx: Context }) {
  const { path, user, local } = ctx;
  return (
    <>
      <header>
        <div className="wrap headerInner">
          <a className="logo" href="/">
            <svg width="37" height="34" viewBox="0 0 38 32" fill="#254bf2">
              <path d="M0 30 5 18h7L7 30zm10 0 8-20h7l-8 20zm10 0L31 2h7L27 30z" />
            </svg>
            Goal Ladder
          </a>
          <nav>
            {nav.map(([href, label, Icon]) => (
              <a
                key={href}
                href={href}
                aria-current={
                  path === href || (href !== "/" && path.startsWith(href + "/"))
                    ? "page"
                    : undefined
                }
              >
                <Icon size={17} />
                {label}
              </a>
            ))}
          </nav>
          <div className="account">
            {local && (
              <span
                className="demo"
                title="Включены вымышленные профили и локальная почта"
              >
                Демо
              </span>
            )}
            {user ? (
              <a href="/me" className="accountLink">
                <Avatar uid={user.id} name={user.name} />
                <span>{user.name}</span>
              </a>
            ) : (
              <a className="btn dark" href="/login">
                Войти <ArrowUpRight size={17} />
              </a>
            )}
          </div>
        </div>
      </header>
      <Notices />
    </>
  );
}
export function Footer() {
  return (
    <footer className="wrap">
      <span>Goal Ladder</span>
      <a href="/rules">
        <BookOpen size={16} />
        Правила
      </a>
    </footer>
  );
}
export function Progress({ g }: { g: Row }) {
  const value = percent(g.done, g.days);
  return (
    <div className="progress">
      <div>
        <b>{g.done}</b> / {g.days} <span>{value}%</span>
      </div>
      <progress max={g.days} value={g.done} aria-label="Прогресс" />
    </div>
  );
}
export function Mark({ g }: { g: Row }) {
  if (g.archived || g.today > g.days)
    return <span className="tag">Завершено</span>;
  return g.active ? (
    <span className="tag success">
      <Check size={14} />
      Сегодня выполнено
    </span>
  ) : (
    <CheckIn id={g.id} day={g.today} images={g.images} />
  );
}
export function Hero({ goal }: { goal?: Row }) {
  return (
    <section className={"hero" + (goal ? " personal" : "")}>
      <div className="heroText">
        {goal ? (
          <>
            <div className="eyebrow">
              {goal.today > goal.days
                ? "Срок истёк"
                : "День " + goal.today + " из " + goal.days}{" "}
              · {goal.done} {daysLabel(goal.done)} выполнено
            </div>
            <h1>{goal.title}</h1>
            <p>{goal.step}</p>
            <div className="cta">
              <Mark g={goal} />
              <a href={"/p/" + goal.id}>
                Открыть дневник <ArrowRight size={17} />
              </a>
            </div>
          </>
        ) : (
          <>
            <h1>
              Шаг за шагом<span>.</span>
            </h1>
            <p>
              Поставьте цель, выберите срок и отмечайте прогресс вместе с
              другими участниками.
            </p>
            <div className="cta">
              <a className="btn" href="/join">
                <Plus size={19} />
                Поставить цель
              </a>
              <a href="/rules">
                Как это работает <ArrowRight size={16} />
              </a>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
export function Switch({
  ctx,
  options,
}: {
  ctx: Context;
  options: string[][];
}) {
  const active = options.some((x) => x[0] === ctx.q.sort)
    ? ctx.q.sort
    : options[0][0];
  return (
    <div className="switch">
      {options.map(([key, label]) => (
        <a
          key={key}
          href={url(ctx.path, ctx.q, { sort: key })}
          aria-current={active === key ? "true" : undefined}
        >
          {label}
        </a>
      ))}
    </div>
  );
}
const search =
  "strpos(lower(name collate pg_unicode_fast),lower($1 collate pg_unicode_fast))>0";
export async function Board({
  ctx,
  mini = false,
  feed = false,
}: {
  ctx: Context;
  mini?: boolean;
  feed?: boolean;
}) {
  const { q } = ctx;
  const votes = q.sort === "votes",
    today = feed && q.sort === "today",
    page = mini ? 1 : pageOf(q),
    limit = mini ? 6 : 12;
  const order = feed && !votes ? "joined desc,id" : votes ? "vrank" : "rank";
  const where =
    " where " +
    search +
    (votes ? " and voting" : "") +
    (today ? " and active" : "");
  const args = [mini ? "" : (q.s || "").trim().slice(0, 100)];
  const result = await rows(
    "select * from board" +
      where +
      " order by " +
      order +
      " limit $2 offset $3",
    [...args, limit, (page - 1) * limit],
  );
  const count = mini
    ? 0
    : (await one("select count(*) as n from board" + where, args))!.n;
  const tabs = (
    <Switch
      ctx={ctx}
      options={
        feed
          ? [
              ["new", "Новые"],
              ["votes", "Популярные"],
              ["today", "Сегодня"],
            ]
          : [
              ["days", "По дням"],
              ["votes", "По голосам"],
            ]
      }
    />
  );
  return (
    <section className={feed ? "feed" : "panel board"}>
      {mini ? (
        <div className="between titleBar">
          <h2>
            <ChartNoAxesColumnIncreasing />
            Рейтинг
          </h2>
          {tabs}
        </div>
      ) : (
        <div className="between titleBar">
          {tabs}
          <SearchBox ctx={ctx} />
        </div>
      )}
      {!feed && result.length > 0 && (
        <div className="rankRow labels">
          <span>№</span>
          <span>Участник</span>
          <span>Цель</span>
          <span>Прогресс</span>
          <span>Голоса</span>
        </div>
      )}
      <div className={feed ? "cards" : ""}>
        {result.map((g) => {
          const n = votes ? g.vrank : g.rank;
          const profile = (
            <div className="person">
              <Avatar uid={g.uid} name={g.name} />
              <strong>{g.name}</strong>
            </div>
          );
          const score = (
            <span className="score">
              <ThumbsUp size={15} />
              {g.voting ? g.votes : "—"}
            </span>
          );
          return (
            <a
              className={feed ? "panel member" : "rankRow"}
              href={"/p/" + g.id}
              key={g.id}
            >
              {feed ? (
                <>
                  <div className="between">
                    {profile}
                    {score}
                  </div>
                  <h3>{g.title}</h3>
                  <p className="muted">{g.step}</p>
                  <Progress g={g} />
                  <div className="between">
                    <small className={g.active ? "green" : ""}>
                      {g.active
                        ? "✓ Сегодня выполнено"
                        : g.today > g.days
                          ? "Срок истёк"
                          : "День " + g.today + " из " + g.days}
                    </small>
                    <ArrowUpRight size={18} />
                  </div>
                </>
              ) : (
                <>
                  <span className={"rank r" + n}>
                    {n < 4 ? (
                      <>
                        <Medal size={24} />
                        <b>{n}</b>
                      </>
                    ) : (
                      n
                    )}
                  </span>
                  {profile}
                  <span className="goalTitle">{g.title}</span>
                  <Progress g={g} />
                  {score}
                </>
              )}
            </a>
          );
        })}
      </div>
      {!result.length && (
        <p className="empty">
          {q.s
            ? "Никого не нашли. Попробуйте другое имя."
            : "Пока нет участников в этой подборке."}{" "}
          <a href={feed ? "/feed" : "/leaderboard"}>Все участники</a>
        </p>
      )}
      {mini ? (
        <a
          className="more"
          href={"/leaderboard" + (votes ? "?sort=votes" : "")}
        >
          Весь рейтинг <ArrowRight size={16} />
        </a>
      ) : (
        <Pager ctx={ctx} page={page} total={count} />
      )}
    </section>
  );
}
export function stamp(date: Date) {
  return (
    date.toLocaleString("ru-RU", {
      timeZone: "Europe/Moscow",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }) + " мск"
  );
}
export function elapsed(d: Date) {
  const n = Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000));
  return n === 0
    ? "только что"
    : n < 60
      ? n + " мин назад"
      : n < 1440
        ? Math.floor(n / 60) + " ч назад"
        : d.toLocaleDateString("ru-RU");
}
export function TopicList({
  topics,
  mini = false,
}: {
  topics: Row[];
  mini?: boolean;
}) {
  return (
    <>
      {topics.map((t) => (
        <a className="topicRow" href={"/forum/" + t.id} key={t.id}>
          {!mini && <Avatar name={t.name} uid={t.uid} />}
          <div>
            <div className="meta">
              <span className={"section c" + (t.category % 5)}>
                {t.section}
              </span>
              <span>{elapsed(t.activity)}</span>
            </div>
            <h3>{t.title}</h3>
            <div className="meta">
              {mini && <Avatar name={t.name} uid={t.uid} />}
              {t.name}
              <span className="replyCount">
                <MessageCircle size={15} />
                {t.replies}
              </span>
            </div>
          </div>
        </a>
      ))}
      {!topics.length && (
        <p className="empty">Тем пока нет. Создайте первую на форуме.</p>
      )}
    </>
  );
}
export async function ForumSide() {
  const topics = await rows(
    "select * from discussions order by activity desc,id limit 3",
  );
  return (
    <aside className="panel forumSide">
      <div className="titleBar between">
        <h2>
          <MessagesSquare />
          Обсуждения
        </h2>
        <a href="/forum" className="icon" aria-label="Открыть форум">
          <ArrowUpRight />
        </a>
      </div>
      <TopicList topics={topics} mini />
      <a className="more" href="/forum">
        На форум <ArrowRight size={16} />
      </a>
    </aside>
  );
}
