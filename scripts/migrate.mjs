import pg from "pg";
import { getMigrations } from "better-auth/db/migration";
import { existsSync, readFileSync, readdirSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (!process.env.DATABASE_URL) throw Error("DATABASE_URL missing");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = await pool.connect();
try {
  await db.query("SELECT pg_advisory_lock(2130451)");
  const auth = await getMigrations({
    database: pool,
    rateLimit: { enabled: true, storage: "database" },
  });
  await auth.runMigrations();
  await db.query(
    "CREATE TABLE IF NOT EXISTS ladder_migrations (name text primary key, applied timestamptz default now())",
  );
  for (const file of readdirSync("db")
    .filter((x) => x.endsWith(".sql"))
    .sort()) {
    if (
      (await db.query("select 1 from ladder_migrations where name=$1", [file]))
        .rowCount
    )
      continue;
    await db.query("begin");
    await db.query(readFileSync("db/" + file, "utf8"));
    await db.query("insert into ladder_migrations(name) values($1)", [file]);
    await db.query("commit");
    console.log("Applied", file);
  }
} finally {
  db.release(true);
  await pool.end();
}
