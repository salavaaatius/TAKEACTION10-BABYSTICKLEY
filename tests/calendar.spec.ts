import { test, expect } from "@playwright/test";
import pg from "pg";
import { loadEnvFile } from "node:process";
if (!process.env.CI) loadEnvFile(".env.local");
test("Границы дня в PostgreSQL, смена часового пояса и конец события", async () => {
  const url = process.env.DATABASE_URL!;
  expect(new URL(url).hostname).toBe("127.0.0.1");
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    await db.query("begin");
    const cases =
      await db.query(`select (instant at time zone zone)::date - date '2026-03-08' + 1 as day from
 (values ('2026-03-07T20:59:59Z'::timestamptz,'Europe/Moscow'), ('2026-03-07T21:00:00Z','Europe/Moscow'),
 ('2026-03-08T04:59:59Z','America/New_York'), ('2026-03-08T05:00:00Z','America/New_York'),
 ('2026-03-09T03:59:59Z','America/New_York'),('2026-03-09T04:00:00Z','America/New_York')) t(instant,zone)`);
    expect(cases.rows.map((r) => r.day)).toEqual([0, 1, 0, 1, 1, 2]);
    for (const days of [1, 3, 10, 30, 43, 366]) {
      const e = (
        await db.query(
          `insert into events(title,starts,days,zone,closes) select 'test',d-$1::int+1,$1,'UTC',d from (select (now() at time zone 'UTC')::date d) s returning id`,
          [days],
        )
      ).rows[0];
      const read = async () =>
        (
          await db.query("select today,accepting from schedule where id=$1", [
            e.id,
          ])
        ).rows[0];
      expect(await read()).toEqual({ today: days, accepting: true });
      await db.query(
        "update events set starts=starts-1,closes=closes-1 where id=$1",
        [e.id],
      );
      expect(await read()).toEqual({ today: days + 1, accepting: false });
    }
  } finally {
    await db.query("rollback");
    await db.end();
  }
});
