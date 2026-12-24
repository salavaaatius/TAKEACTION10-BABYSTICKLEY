import { existsSync } from "node:fs";
import pg from "pg";
import nodemailer from "nodemailer";
const env = process.env;
if (existsSync(".env.local") || env.LOCAL_MAIL === "1")
  throw Error("Use a clean deployment without .env.local or local mail.");
for (const key of [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "SMTP_URL",
  "MAIL_FROM",
  "ADMIN_EMAILS",
]) {
  if (!env[key]?.trim()) throw Error("Missing configuration: " + key);
}
const origin = new URL(env.BETTER_AUTH_URL);
if (origin.protocol !== "https:" || origin.origin !== env.BETTER_AUTH_URL)
  throw Error(
    "BETTER_AUTH_URL must be an HTTPS origin without a trailing slash",
  );
if (env.BETTER_AUTH_SECRET.length < 32)
  throw Error("Generate a stronger secret");
const smtp = new URL(env.SMTP_URL);
if (
  smtp.protocol !== "smtps:" &&
  !(smtp.protocol === "smtp:" && smtp.searchParams.get("requireTLS") === "true")
)
  throw Error("Use SMTPS or require STARTTLS");
const c = new pg.Client({
  connectionString: env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
});
try {
  await c.connect();
  await c.query("select 1 from board limit 0");
  await c.query("select 1 from earned_days limit 0");
  if (
    (await c.query('select 1 from "user" where id=$1', ["sample-0"])).rowCount
  )
    throw Error("Demo data detected");
} finally {
  await c.end();
}
await nodemailer.createTransport(env.SMTP_URL).verify();
console.log("Production preflight passed");
