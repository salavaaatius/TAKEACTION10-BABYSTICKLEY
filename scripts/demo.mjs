import pg from "pg";
import { existsSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (
  process.env.LOCAL_MAIL !== "1" ||
  process.env.BETTER_AUTH_URL !== "http://127.0.0.1:3100" ||
  new URL(process.env.DATABASE_URL).hostname !== "127.0.0.1"
)
  throw Error("Local demos only");
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const q = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const people = [
  [
    "Алиса Миронова",
    "Пробежать полумарафон",
    "Бегать по 5 км",
    26,
    30,
    "Впервые пробежала весь маршрут вдоль реки без остановок.",
  ],
  [
    "Марк Волков",
    "Запустить свой первый продукт",
    "Час работы над прототипом",
    23,
    30,
    "Сегодня провёл первую проверку с пользователем.",
  ],
  [
    "Соня Левина",
    "Собрать портфолио иллюстраций",
    "Один скетч в день",
    21,
    28,
    "Закончила серию набросков городской архитектуры.",
  ],
  [
    "Данил Орлов",
    "Читать на английском",
    "Прочитать 15 страниц",
    19,
    21,
    "Выписал новые выражения из рассказа.",
  ],
  [
    "Лера Светлова",
    "Освоить игру на гитаре",
    "Разбирать аккорды 20 минут",
    17,
    30,
    "Получился сложный переход.",
  ],
  [
    "Тимур Беляев",
    "Подтянуться 15 раз",
    "Сделать три подхода",
    14,
    21,
    "Дал себе больше отдыха между подходами.",
  ],
  [
    "Женя Зимина",
    "Освоить Python",
    "Решать по задаче",
    12,
    20,
    "Попробовала словари в новом задании.",
  ],
  [
    "Олег Нестеров",
    "Наладить режим сна",
    "Убирать телефон в 22 часа",
    8,
    14,
    "Стало проще засыпать.",
  ],
  [
    "Анна Рощина",
    "Оформить фотокнигу",
    "Обработать пять кадров",
    6,
    7,
    "Собрала первый разворот.",
  ],
];
const topics = [
  [
    "Как вернуться в ритм после пропуска?",
    5,
    "Пропустила несколько дней из-за поездки. Как вы возвращаетесь к привычному темпу?",
    [
      "Начинаю с самого простого шага, который точно выполню.",
      "Мне помогает заранее выделить время на утро.",
      "Планирую только следующий день.",
    ],
  ],
  [
    "Утренние пробежки зимой",
    2,
    "Что помогает выйти на пробежку, когда за окном ещё темно?",
    [
      "Выбираю освещённый маршрут вдоль набережной.",
      "Мы договорились бегать вместе по выходным.",
    ],
  ],
  [
    "Делимся рабочими плейлистами",
    1,
    "Под что лучше концентрироваться на сложной задаче?",
    ["Чаще всего под инструментальный джаз."],
  ],
  [
    "Как вести дневник прогресса?",
    3,
    "Записываете только результат или ощущения тоже?",
    [],
  ],
  [
    "Рисунок за 15 минут",
    4,
    "Какие упражнения вы делаете перед началом работы?",
    [],
  ],
];
try {
  await q("begin");
  if (await q("select 1 from \"user\" where id='sample-0'"))
    throw Error("Demo already installed");
  for (const [
    i,
    [name, title, step, count, duration, note],
  ] of people.entries()) {
    const uid = "sample-" + i;
    const days = Number(process.env.DEMO_DAYS || duration);
    if (!Number.isSafeInteger(days) || days < 1)
      throw Error("Invalid DEMO_DAYS");
    const today = Math.min(days, count + 1);
    await q(
      'insert into "user"(id,name,email,"emailVerified","createdAt","updatedAt") values($1,$2,$3,true,now(),now())',
      [uid, name, uid + "@example.invalid"],
    );
    const e = await q(
      "insert into events(title,starts,days,zone,closes) select $1,d,$2,'Europe/Moscow',d+$2::int-1 from (select (now() at time zone 'Europe/Moscow')::date-$3::int+1 d) s returning *",
      [title, days, today],
    );
    const g = await q(
      "insert into goals(uid,event,title,step,joined,direction) values($1,$2,$3,$4,now()-($5::int-1)*interval '1 day',$6) returning id",
      [
        uid,
        e.id,
        title,
        step,
        today,
        [
          "body",
          "discipline",
          "mind",
          "mind",
          "mind",
          "body",
          "mind",
          "discipline",
          "discipline",
        ][i],
      ],
    );
    for (let day = 1; day <= today; day++) {
      if (
        today > 1 &&
        day === (i % 3 === 0 ? today - 1 : i % 3 === 1 ? today : 1)
      )
        continue;
      const c = await q(
        "insert into checkins(goal,day,created) values($1,$2,now()-$3::int*interval '1 day') returning id",
        [g.id, day, today - day],
      );
      if (day === today || (i % 3 === 1 && day === today - 1))
        await q("insert into notes(id,body) values($1,$2)", [c.id, note]);
    }
  }
  for (const [i, [title, category, body, answers]] of topics.entries()) {
    const t = await q(
      "insert into topics(uid,title,category,body,created) values($1,$2,$3,$4,now()-$5::int*interval '1 hour') returning id",
      ["sample-" + (i + 2), title, category, body, i + 1],
    );
    for (const [j, reply] of answers.entries())
      await q(
        "insert into posts(uid,body,topic,created) values($1,$2,$3,now()-$4::int*interval '1 minute')",
        ["sample-" + (j + 4), reply, t.id, 15 + i * 60 - j],
      );
  }
  await q(
    "insert into votes(voter,goal,day) select uid,(select id from profiles where active order by done desc limit 1),(select today from profiles where active order by done desc limit 1) from goals where uid in ('sample-1','sample-2','sample-4')",
  );
  await q("commit");
  console.log("Demo data ready");
} finally {
  await db.end();
}
