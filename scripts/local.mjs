import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  unlinkSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const dir = process.env.PGBIN || "C:/Program Files/PostgreSQL/18/bin";
const data = ".local/pgdata";
function pg(name, args, optional = false) {
  const cmd = spawnSync(join(dir, name + ".exe"), args, {
    stdio: optional ? "ignore" : "inherit",
    windowsHide: true,
  });
  if (cmd.error) throw cmd.error;
  if (cmd.status && !optional) throw new Error(name + " failed");
  return cmd.status === 0;
}
if (process.argv[2] === "stop") {
  pg("pg_ctl", ["-D", data, "-m", "fast", "stop"]);
  process.exit();
}
const random = () => randomBytes(36).toString("hex");
mkdirSync(".local", { recursive: true });
const config = ".env.local";
if (!existsSync(config)) {
  if (existsSync(data))
    throw Error("Restore .env.local before starting this database");
  writeFileSync(
    config,
    [
      "DATABASE_URL=postgresql://ladder:" +
        random() +
        "@127.0.0.1:55438/postgres",
      "BETTER_AUTH_SECRET=" + random(),
      "BETTER_AUTH_URL=http://127.0.0.1:3100",
      "LOCAL_MAIL=1",
      "NEXT_TELEMETRY_DISABLED=1",
      "",
    ].join("\n"),
    { flag: "wx" },
  );
}
const password =
  /^DATABASE_URL=postgresql:\/\/ladder:([a-f0-9]+)@127\.0\.0\.1:55438\/postgres$/m.exec(
    readFileSync(config, "utf8"),
  )?.[1];
if (!password)
  throw Error("Use db:local only with the generated local configuration");
if (!existsSync(data + "/PG_VERSION")) {
  const pass = ".local/init-secret";
  writeFileSync(pass, password + "\n", { flag: "wx" });
  try {
    pg("initdb", [
      "-D",
      data,
      "-U",
      "ladder",
      "--pwfile=" + pass,
      "-A",
      "scram-sha-256",
      "-E",
      "UTF8",
      "--locale=C",
      "--no-instructions",
    ]);
  } finally {
    unlinkSync(pass);
  }
}
if (!pg("pg_ctl", ["-D", data, "status"], true))
  pg("pg_ctl", [
    "-D",
    data,
    "-l",
    ".local/postgres.log",
    "-o",
    "-h 127.0.0.1 -p 55438",
    "-w",
    "start",
  ]);
