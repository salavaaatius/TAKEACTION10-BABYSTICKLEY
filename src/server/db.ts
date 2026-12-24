import pg from "pg";
const state = globalThis as typeof globalThis & { ladder?: pg.Pool };
export const pool = (state.ladder ??= new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: process.env.VERCEL_ENV ? 3 : 10,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 5000,
  statement_timeout: 10000,
}));
if (!pool.listenerCount("error"))
  pool.on("error", () => console.error("Idle database connection closed"));
export async function rows<T = Record<string, any>>(
  sql: string,
  args: unknown[] = [],
): Promise<T[]> {
  return (await pool.query(sql, args)).rows;
}
export async function one<T = Record<string, any>>(
  sql: string,
  args: unknown[] = [],
): Promise<T | undefined> {
  return (await rows<T>(sql, args))[0];
}
export const local =
  process.env.LOCAL_MAIL === "1" &&
  process.env.BETTER_AUTH_URL === "http://127.0.0.1:3100" &&
  process.env.DATABASE_URL?.includes("@127.0.0.1:") === true;
export function isAdmin(email: string) {
  return (process.env.ADMIN_EMAILS || "")
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .includes(email.toLowerCase());
}
