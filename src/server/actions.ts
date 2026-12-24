import type { PoolClient } from "pg";
import { z } from "zod";
import sharp from "sharp";
import { hasZone } from "@/lib/rules.mjs";
import { dayXP, directions } from "@/lib/experience.mjs";
import { isAdmin } from "./db";
import type { Viewer } from "./auth";
const id = z.uuid();
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((s) => !s.includes("\0"));
const zone = text(80).refine(hasZone);
const days = z.coerce.number().int().positive().max(2147483647);
const goal = { title: text(110), step: text(160) };
const kind = z.enum(["posts", "topics", "notes", "comments"]);
const post = text(4000);
const flags = {
  voting: z.boolean(),
  images: z.boolean(),
  public: z.boolean(),
  open: z.boolean(),
};
const data = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("goal"),
    ...goal,
    direction: z.enum(Object.keys(directions)).default("discipline"),
    event: id.optional(),
    zone,
    days,
    voting: z.boolean(),
    images: z.boolean(),
  }),
  z.object({ action: z.literal("archive"), id }),
  z.object({
    action: z.literal("check"),
    id,
    day: days,
    body: z.string().trim().max(1200),
    photo: z.string().max(4200000).optional(),
  }),
  z.object({ action: z.literal("vote"), id, day: days }),
  z.object({
    action: z.literal("topic"),
    title: text(130),
    body: post,
    category: days,
  }),
  z.object({ action: z.literal("reply"), id, body: post }),
  z.object({ action: z.literal("comment"), id, body: text(1200) }),
  z.object({
    action: z.literal("edit"),
    kind,
    id,
    body: post,
    title: text(130).optional(),
  }),
  z.object({ action: z.literal("remove"), kind, id }),
  z.object({ action: z.literal("report"), kind, id, reason: text(500) }),
  z.object({ action: z.literal("resolve"), id }),
  z.object({ action: z.literal("block"), uid: text(100), block: z.boolean() }),
  z.object({ action: z.literal("category"), title: text(50) }),
  z.object({
    action: z.literal("event"),
    id: id.optional(),
    ...flags,
    title: text(110),
    starts: z.iso.date(),
    closes: z.iso.date(),
    days,
    zone,
  }),
]);
export class Invalid extends Error {}
function ensure(
  condition: unknown,
  message = "Действие недоступно. Обновите страницу.",
): asserts condition {
  if (!condition) throw new Invalid(message);
}
export async function execute(
  db: PoolClient,
  user: NonNullable<Viewer>,
  body: unknown,
) {
  const input = data.safeParse(body);
  ensure(input.success, "Проверьте заполнение полей и длину текста.");
  const a = input.data;
  const uid = user.id;
  const query = async (sql: string, params: unknown[] = []) =>
    (await db.query(sql, params)).rows[0];
  const audit = async (target: string) =>
    query("insert into audit(uid,action,target) values($1,$2,$3)", [
      uid,
      a.action,
      target,
    ]);
  const locked = await query('select id from "user" where id=$1 for update', [
    uid,
  ]);
  ensure(
    locked && (await query("select 1 from members where id=$1", [uid])),
    "Доступ ограничен.",
  );
  switch (a.action) {
    case "goal": {
      ensure(
        !(await query("select id from goals where uid=$1 and not archived", [
          uid,
        ])),
        "Сначала завершите текущую цель в профиле.",
      );
      let event = a.event;
      if (event) {
        ensure(
          await query(
            "select 1 from schedule where id=$1 and public and accepting for share",
            [event],
          ),
          "Регистрация на событие закрыта.",
        );
      } else {
        ensure(
          await query("select 1 from pg_timezone_names where name=$1", [
            a.zone,
          ]),
          "Выберите другой часовой пояс.",
        );
        event = (
          await query(
            "insert into events(title,starts,days,zone,closes,voting,images) select $1,d,$2::int,$3,d+($2::int-1),$4,$5 from (select (now() at time zone $3)::date d) s returning id",
            [a.title, a.days, a.zone, a.voting, a.images],
          )
        ).id;
      }
      const g = await query(
        "insert into goals(uid,event,title,step,direction) values($1,$2,$3,$4,$5) returning id",
        [uid, event, a.title, a.step, a.direction],
      );
      return { url: "/p/" + g.id };
    }
    case "archive": {
      ensure(
        await query(
          "update goals set archived=true where id=$1 and uid=$2 and not archived returning id",
          [a.id, uid],
        ),
      );
      await audit(a.id);
      return { url: "/me" };
    }
    case "check": {
      const g = await query(
        "select * from profiles where id=$1 and uid=$2 and not archived",
        [a.id, uid],
      );
      ensure(
        g && g.today === a.day && g.today >= g.first_day && g.today <= g.days,
        "Отметиться можно только за сегодня в пределах срока цели.",
      );
      const check = await query(
        "insert into checkins(goal,day,created) values($1,$2,clock_timestamp()) on conflict do nothing returning id",
        [a.id, g.today],
      );
      if (!check) return { message: "Сегодня уже есть отметка." };
      let image;
      if (a.photo) {
        ensure(g.images, "Вложения выключены.");
        try {
          const raw = Buffer.from(a.photo, "base64");
          ensure(raw.length <= 3145728);
          const src = sharp(raw, {
            limitInputPixels: 20000000,
            failOn: "error",
          });
          const meta = await src.metadata();
          ensure(["jpeg", "png", "webp"].includes(meta.format));
          image = await src
            .rotate()
            .resize({
              width: 1280,
              height: 1280,
              fit: "inside",
              withoutEnlargement: true,
            })
            .webp({ quality: 82 })
            .toBuffer();
        } catch {
          throw new Invalid(
            "Нужно изображение JPEG, PNG или WebP до 3 МБ и 20 Мп.",
          );
        }
      }
      if (a.body || image)
        await query("insert into notes(id,body,photo) values($1,$2,$3)", [
          check.id,
          a.body,
          image,
        ]);
      const earned = await query(
        "select 1 from earned_days where uid=$1 and checkin=$2",
        [uid, check.id],
      );
      return {
        message: earned
          ? `Шаг засчитан! +${dayXP} XP`
          : "Шаг засчитан! Опыт за эти сутки уже получен.",
      };
    }
    case "vote": {
      const g = await query(
        "select 1 from board where id=$1 and uid<>$2 and voting and active and today=$3 and today<=days",
        [a.id, uid, a.day],
      );
      ensure(
        g,
        "Поддержать можно другого участника после его сегодняшней отметки.",
      );
      await query(
        "insert into votes(voter,goal,day) values($1,$2,$3) on conflict(voter,voted_on) do update set goal=excluded.goal,day=excluded.day",
        [uid, a.id, a.day],
      );
      return { message: "Ваш голос учтён." };
    }
    case "topic": {
      const topic = await query(
        "insert into topics(uid,title,category,body) values($1,$2,$3,$4) returning id",
        [uid, a.title, a.category, a.body],
      );
      return { url: "/forum/" + topic.id };
    }
    case "reply": {
      ensure(
        await query(
          "insert into posts(uid,topic,body) select $1,id,$3 from discussions where id=$2 returning id",
          [uid, a.id, a.body],
        ),
      );
      return { url: "/forum/" + a.id + "?last=1#end" };
    }
    case "comment": {
      ensure(
        await query(
          "insert into comments(uid,note,body) select $1,n.id,$3 from notes n join checkins c on n.id=c.id join profiles p on p.id=c.goal where n.id=$2 and p.public and not n.hidden returning id",
          [uid, a.id, a.body],
        ),
      );
      return { message: "Комментарий добавлен." };
    }
    case "edit":
    case "remove":
    case "report": {
      // Only table names from the closed Zod enum reach SQL.
      const source = {
        topics: "select id,uid from discussions",
        posts:
          "select p.id,p.uid from posts p join discussions t on t.id=p.topic where not p.hidden",
        notes:
          "select n.id,g.uid from notes n join checkins c on c.id=n.id join profiles g on g.id=c.goal where not n.hidden and g.public",
        comments:
          "select m.id,m.uid from comments m join notes n on n.id=m.note join checkins c on c.id=n.id join profiles g on g.id=c.goal where not m.hidden and not n.hidden and g.public",
      }[a.kind];
      const target = await query(
        "select uid from (" + source + ") visible where id=$1",
        [a.id],
      );
      ensure(target);
      if (a.action === "report") {
        await query(
          "insert into reports(uid,kind,target,reason) values($1,$2,$3,$4) on conflict do nothing",
          [uid, a.kind, a.id, a.reason],
        );
        return { message: "Жалоба отправлена." };
      }
      if (a.action === "edit") {
        ensure(target.uid === uid);
        if (a.kind === "notes" || a.kind === "comments")
          ensure(a.body.length <= 1200, "Максимум 1200 символов.");
        if (a.kind === "topics") {
          ensure(a.title);
          await query("update topics set body=$2,title=$3 where id=$1", [
            a.id,
            a.body,
            a.title,
          ]);
        } else
          await query("update " + a.kind + " set body=$2 where id=$1", [
            a.id,
            a.body,
          ]);
        return { message: "Изменения сохранены." };
      }
      ensure(target.uid === uid || user.admin);
      await query("update " + a.kind + " set hidden=true where id=$1", [a.id]);
      await audit(a.kind + "/" + a.id);
      return a.kind === "topics"
        ? { url: "/forum" }
        : { message: "Публикация скрыта." };
    }
  }
  ensure(user.admin, "Требуются права администратора.");
  switch (a.action) {
    case "resolve":
      ensure(
        await query(
          "update reports set resolved=true where id=$1 returning id",
          [a.id],
        ),
      );
      await audit(a.id);
      break;
    case "block": {
      const target = await query(
        'select email from "user" where id=$1 for update',
        [a.uid],
      );
      ensure(target && !isAdmin(target.email));
      await query(
        a.block
          ? "insert into blocked(uid) values($1) on conflict do nothing"
          : "delete from blocked where uid=$1",
        [a.uid],
      );
      await audit((a.block ? "block/" : "unblock/") + a.uid);
      break;
    }
    case "category":
      await query("insert into categories(title) values($1)", [a.title]);
      await audit(a.title);
      break;
    case "event": {
      ensure(
        await query("select 1 from pg_timezone_names where name=$1", [a.zone]),
        "Неизвестный часовой пояс.",
      );
      const args = [
        a.title,
        a.starts,
        a.days,
        a.zone,
        a.closes,
        a.public,
        a.open,
        a.voting,
        a.images,
      ];
      if (a.id) {
        const e = await query(
          "select *,starts::text as start_text from events where id=$1 for update",
          [a.id],
        );
        ensure(e);
        if (await query("select 1 from goals where event=$1", [a.id]))
          ensure(
            e.start_text === a.starts && e.days === a.days && e.zone === a.zone,
            "После вступления участников календарь фиксируется.",
          );
        await query(
          "update events set title=$1,starts=$2,days=$3,zone=$4,closes=$5,public=$6,open=$7,voting=$8,images=$9 where id=$10",
          [...args, a.id],
        );
        await audit(a.id);
      } else {
        const result = await query(
          "insert into events(title,starts,days,zone,closes,public,open,voting,images) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id",
          args,
        );
        await audit(result.id);
      }
      break;
    }
  }
  return { message: "Сохранено." };
}
