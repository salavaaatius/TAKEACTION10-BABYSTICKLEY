import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createConnection } from "node:net";
function run(...args) {
  const p = spawnSync(process.execPath, args, {
    stdio: "inherit",
    windowsHide: true,
  });
  if (p.error) throw p.error;
  if (p.status !== 0) process.exit(p.status || 1);
}
run("scripts/local.mjs");
const next = "node_modules/next/dist/bin/next";
if (!existsSync(next))
  throw Error(
    "Install dependencies using pnpm install --frozen-lockfile first.",
  );
const busy = await new Promise((resolve) => {
  const client = createConnection({ host: "127.0.0.1", port: 3100 });
  client.once("connect", () => {
    client.destroy();
    resolve(true);
  });
  client.once("error", () => resolve(false));
});
if (busy) {
  console.log("Port 3100 is already in use. Check http://127.0.0.1:3100");
  process.exit();
}
run("scripts/migrate.mjs");
if (!existsSync(".next/BUILD_ID")) run(next, "build", "--webpack");
console.log("Goal Ladder: http://127.0.0.1:3100");
run(next, "start", "-H", "127.0.0.1", "-p", "3100");
