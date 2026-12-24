import { appOrigin } from "../src/lib/origin.mjs";

export function hostedConfig(env) {
  if (env.VERCEL_ENV !== "production")
    throw Error("Only production deployments can prepare the hosted database");
  if (env.VERCEL_GIT_COMMIT_REF && env.VERCEL_GIT_COMMIT_REF !== "main")
    throw Error("Deploy the checked main branch");
  const origin = appOrigin(env);
  if (!origin || !/^https:\/\/[a-z\d][a-z\d.-]*[a-z\d]$/.test(origin))
    throw Error("Set the production HTTPS address");
  if (env.LOCAL_MAIL !== "0")
    throw Error("Set LOCAL_MAIL=0 for hosted installations");
  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.trim().length < 32)
    throw Error("Generate a separate BETTER_AUTH_SECRET");
  if (!env.ADMIN_EMAILS?.trim() || !env.MAIL_FROM?.trim())
    throw Error("Set ADMIN_EMAILS and MAIL_FROM");
  // Avoid URL parser errors containing connection strings in the build log.
  const parse = (key) => {
    const url = URL.parse(env[key] || "");
    if (!url) throw Error("Check " + key);
    return url;
  };
  const db = parse("DATABASE_URL");
  if (
    !["postgres:", "postgresql:"].includes(db.protocol) ||
    db.searchParams.get("sslmode") !== "verify-full" ||
    db.hostname.split(".")[0].endsWith("-pooler")
  )
    throw Error("Use a direct PostgreSQL connection with sslmode=verify-full");
  const mail = parse("SMTP_URL");
  if (
    !mail.username ||
    !mail.password ||
    !(
      mail.protocol === "smtps:" ||
      (mail.protocol === "smtp:" &&
        mail.searchParams.get("requireTLS") === "true")
    )
  )
    throw Error("Set an authenticated SMTPS or STARTTLS transport");
  return origin;
}
