import { headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { one, rows, local } from "@/server/db";
import { viewer } from "@/server/auth";
import {
  Header,
  Footer,
  Hero,
  ForumSide,
  Board,
  Avatar,
  type Context,
} from "@/components/common";
import { Join, Auth, Logout } from "@/components/forms";
import { Forum, Profile } from "@/components/community";
import { Admin } from "@/components/admin";
import { Experience } from "@/components/experience";
import { dayXP, levelXP } from "@/lib/experience.mjs";
export const dynamic = "force-dynamic";
async function screen(ctx: Context) {
  const { path, q, user } = ctx;
  if (user?.blocked)
    return (
      <div className="panel narrow">
        <h2>Доступ ограничен</h2>
        <Logout />
      </div>
    );
  const current = () =>
    user
      ? one("select * from profiles where uid=$1 and not archived", [user.id])
      : undefined;
  switch (path) {
    case "/":
      return (
        <>
          <Hero goal={await current()} />
          <div className="columns">
            <Board ctx={ctx} mini />
            <ForumSide />
          </div>
        </>
      );
    case "/feed":
    case "/leaderboard": {
      const goal = await current();
      return (
        <>
          <div className="pageTitle between">
            <h1>{path === "/feed" ? "Участники" : "Рейтинг"}</h1>
            <a className="btn" href={goal ? "/me" : "/join"}>
              {goal ? "Моя цель" : "Поставить цель"}
            </a>
          </div>
          <Board ctx={ctx} feed={path === "/feed"} />
        </>
      );
    }
    case "/join": {
      const goal = await current();
      if (goal) redirect("/p/" + goal.id);
      const events = await rows<{
        id: string;
        title: string;
        today: number;
        days: number;
        zone: string;
      }>(
        "select id,title,days,today,zone from schedule where public and accepting order by starts desc,title",
      );
      return <Join signed={!!user} events={events} />;
    }
    case "/login":
    case "/register":
    case "/forgot":
    case "/reset": {
      const back =
        /^\/(join|me|forum|feed|leaderboard|(forum|p)\/[a-f0-9-]+)$/.test(
          q.next,
        )
          ? q.next
          : "/me";
      if (user && path !== "/reset") redirect(back);
      return (
        <Auth mode={path.slice(1)} token={q.token} back={back} local={local} />
      );
    }
    case "/me": {
      if (!user) redirect("/login");
      const other = await rows(
        "select * from profiles where uid=$1 and archived order by joined desc",
        [user.id],
      );
      const goal = await current();
      return (
        <div className="reading">
          <div className="pageTitle between">
            <h1 className="person">
              <Avatar uid={user.id} name={user.name} />
              {user.name}
            </h1>
            {user.admin && <a href="/admin">Управление</a>}
            <Logout />
          </div>
          <Hero goal={goal} />
          <Experience uid={user.id} />
          {other.length > 0 && (
            <section className="panel pad">
              <h2>Архив</h2>
              {other.map((g) => (
                <p key={g.id}>
                  <a href={"/p/" + g.id}>
                    {g.title} · {g.done} / {g.days}
                  </a>
                </p>
              ))}
            </section>
          )}
        </div>
      );
    }
    case "/admin":
      if (!user?.admin) notFound();
      return <Admin />;
    case "/forum":
      return <Forum ctx={ctx} />;
    case "/rules":
      return (
        <article className="reading panel pad rules">
          <h1>Как это работает</h1>
          <h2>01 · Выберите шаг и срок</h2>
          <p>
            Создайте цель на любое целое число дней от одного или присоединитесь
            к открытому событию с общим календарём. Укажите действие, которое
            можно повторять каждый день. Одновременно доступна одна текущая
            цель. Её можно перенести в архив. Публичный дневник сохранится.
          </p>
          <h2>02 · Отмечайтесь каждый день</h2>
          <p>
            День меняется в полночь по часовому поясу цели. Одна отметка за
            сегодня засчитывает один выполненный день. Пропуски остаются в
            календаре, накопленный результат сохраняется. Процент показывает
            долю выполненных дней от всего срока события.
          </p>
          <h2 id="xp">03 · Развивайте навыки</h2>
          <p>
            Укажите направление цели — форма, знания, дисциплина или общение.
            Первая отметка за сутки по UTC приносит {dayXP} XP в выбранном
            направлении. При смене цели в те же сутки можно отметить новый шаг.
            Дополнительный опыт за него не начисляется. Стартовый уровень —
            первый, каждые {levelXP} XP открывают следующий. В профиле видны
            награды за 1, 7 и 30 дней с опытом и за развитие двух направлений.
            Дни могут идти с перерывами. Архив сохраняет опыт и награды.
          </p>
          <h2>04 · Следите за рейтингом</h2>
          <p>
            Все неархивные публичные цели участвуют в рейтинге по числу
            выполненных дней, включая цели с истёкшим сроком. В отдельном зачёте
            учитываются полученные голоса. При равных результатах выше тот, кто
            вступил раньше, затем порядок определяет идентификатор цели.
          </p>
          <h2>05 · Поддерживайте других</h2>
          <p>
            После подтверждения почты можно общаться на форуме и в дневниках
            даже без своей цели. За сутки по UTC доступен один голос за другого
            участника, отметившегося сегодня по своему календарю. Повторный
            выбор переносит голос. О нарушениях сообщайте через меню записи.
          </p>
          <p>
            Публикации и фотографии открыты для чтения. Не указывайте в них
            личные данные.
          </p>
          <a href="/join" className="btn">
            Поставить цель
          </a>
        </article>
      );
  }
  if (/^\/p\/[^/]+$/.test(path))
    return <Profile ctx={ctx} id={path.slice(3)} />;
  if (/^\/forum\/[^/]+$/.test(path))
    return <Forum ctx={ctx} id={path.slice(7)} />;
  notFound();
}
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ route?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const path = "/" + ((await params).route || []).join("/");
  const q = Object.fromEntries(
    Object.entries(await searchParams).filter(([, v]) => typeof v === "string"),
  ) as Record<string, string>;
  const ctx = { path, q, user: await viewer(await headers()), local };
  return (
    <>
      <Header ctx={ctx} />
      <main className="wrap">{await screen(ctx)}</main>
      <Footer />
    </>
  );
}
