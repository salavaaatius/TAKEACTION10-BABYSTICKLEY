import { pool, one } from "@/server/db";
import { viewer } from "@/server/auth";
import { execute, Invalid } from "@/server/actions";
import { appOrigin } from "@/lib/origin.mjs";
const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
export async function POST(req: Request) {
  if (
    req.headers.get("origin") !== appOrigin(process.env) ||
    req.headers.get("content-type") !== "application/json"
  )
    return fail("Запрос отклонён.", 403);
  const length = Number(req.headers.get("content-length"));
  if (!length || length > 4250000) return fail("Слишком большой запрос.", 413);
  const user = await viewer(req.headers);
  if (!user || user.blocked)
    return fail("Для этого действия нужен подтверждённый аккаунт.", 403);
  const quota = await one(
    `insert into limits(uid,hits) values($1,1) on conflict(uid) do update set
 hits=case when limits.since < now()-interval '1 minute' then 1 else limits.hits+1 end,
 since=case when limits.since < now()-interval '1 minute' then now() else limits.since end returning hits`,
    [user.id],
  );
  if (quota && quota.hits > 40)
    return fail("Слишком много запросов. Подождите минуту.", 429);
  const data = await req.json().catch(() => null);
  const db = await pool.connect();
  try {
    await db.query("begin");
    const result = await execute(db, user, data);
    await db.query("commit");
    return Response.json(result);
  } catch (e) {
    await db.query("rollback");
    if (e instanceof Invalid) return fail(e.message);
    const code = (e as { code?: string }).code;
    if (code === "23505") return fail("Такая запись уже существует.", 409);
    if (code?.startsWith("22") || code?.startsWith("23"))
      return fail("Проверьте значения полей и диапазон дат.");
    console.error("Request failed", code);
    return fail("Не удалось сохранить изменения.", 500);
  } finally {
    db.release();
  }
}
