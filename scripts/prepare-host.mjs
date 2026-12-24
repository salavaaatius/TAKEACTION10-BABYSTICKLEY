import { existsSync } from "node:fs";
import { hostedConfig } from "./hosting.mjs";

if (existsSync(".env.local")) throw Error("Use a clean checkout");
process.env.BETTER_AUTH_URL = hostedConfig(process.env);
let stage = "Database migrations";
try {
  await import("./migrate.mjs");
  stage = "Production preflight (database and SMTP)";
  await import("./preflight.mjs");
} catch (error) {
  const code = String(error?.code || "");
  const detail = /^[A-Z0-9_]{2,30}$/.test(code) ? " " + code : "";
  console.error(stage + " failed" + detail);
  process.exitCode = 1;
}
