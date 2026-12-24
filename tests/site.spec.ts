import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import pg from "pg";
import sharp from "sharp";
import { loadEnvFile } from "node:process";
if (!process.env.CI) loadEnvFile(".env.local");
const base = "http://127.0.0.1:3100";
const database = process.env.DATABASE_URL!;
if (
  process.env.LOCAL_MAIL !== "1" ||
  process.env.BETTER_AUTH_URL !== base ||
  new URL(database).hostname !== "127.0.0.1"
)
  throw Error("Local test environment required");
const db = new pg.Pool({ connectionString: database });
const key = randomUUID();
const email = key + "@e2e.invalid",
  other = "second-" + email;
const password = randomUUID();
const admin = "test-admin@e2e.invalid";
const users = [email, other];
function mail(to: string, part = "verify-email") {
  return readFileSync(".local/mail.txt", "utf8")
    .trim()
    .split("\n\n")
    .reverse()
    .find((x) => x.includes(to) && x.includes(part))
    ?.split("\n")
    .at(-1);
}
async function register(page: Page, to: string, name: string) {
  await page.goto("/register");
  await confirmRegistration(page, to, name);
  await expect(page.getByRole("button", { name: "Выйти" })).toBeVisible();
}
async function confirmRegistration(page: Page, to: string, name: string) {
  await page.getByLabel("Публичное имя").fill(name);
  await page.getByLabel("Электронная почта").fill(to);
  await page.getByLabel("Пароль").fill(password);
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.getByRole("status")).toContainText("Проверьте почту");
  await expect.poll(() => !!mail(to)).toBe(true);
  const link = mail(to)!;
  expect(link.startsWith(base + "/")).toBeTruthy();
  await page.goto(link);
}
async function api(page: Page, body: Record<string, unknown>, origin = base) {
  return page.request.post("/api/actions", { data: body, headers: { origin } });
}
test.afterAll(async () => {
  // Only clean records owned by this invocation's generated test accounts.
  const c = await db.connect();
  try {
    await c.query("begin");
    const ids = (
      await c.query('select id from "user" where email=any($1)', [users])
    ).rows.map((x) => x.id);
    for (const table of [
      "reports",
      "comments",
      "posts",
      "topics",
      "limits",
      "audit",
      "blocked",
    ])
      await c.query("delete from " + table + " where uid=any($1)", [ids]);
    await c.query("delete from votes where voter=any($1)", [ids]);
    await c.query(
      "delete from notes where id in (select c.id from checkins c join goals g on g.id=c.goal where uid=any($1))",
      [ids],
    );
    await c.query(
      "delete from checkins where goal in (select id from goals where uid=any($1))",
      [ids],
    );
    const personal = await c.query(
      "delete from goals where uid=any($1) returning event, title",
      [ids],
    );
    await c.query(
      "delete from events where (title=$1 or id=any($2)) and not exists(select 1 from goals where event=events.id)",
      [
        key,
        personal.rows.filter((g) => g.title === studyGoal).map((g) => g.event),
      ],
    );
    await c.query('delete from "user" where email=any($1)', [users]);
    await c.query("commit");
  } finally {
    c.release(true);
    await db.end();
  }
});
const studyGoal = "Решить 17 задач по SQL";
test("Из гостевого черновика в личный дневник и рейтинг", async ({ page }) => {
  const address = "study-" + email;
  users.push(address);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/join");
  await page.getByLabel("Цель", { exact: true }).fill(studyGoal);
  await page
    .getByLabel("Ежедневный шаг")
    .fill("Решать одну задачу каждый день");
  await page.getByLabel("Срок в днях").fill("17");
  await page.getByLabel("Направление развития").selectOption("mind");
  await page.getByRole("button", { name: "Продолжить" }).click();
  await page.getByRole("link", { name: "Создать аккаунт" }).click();
  await confirmRegistration(page, address, "Участник практикума");
  await expect(page).toHaveURL(base + "/join");
  await expect(
    page.getByText("17 дней", { exact: false }).first(),
  ).toBeVisible();
  await page.getByText("Опубликовать цель").click();
  await expect(page.locator("h1")).toHaveText(studyGoal);
  await page.getByText("Отметиться сегодня").click();
  await page
    .locator("textarea")
    .fill("Собрал первый запрос с группировкой по дням.");
  await page.getByText("Подтвердить выполнение").click();
  await expect(page.locator(".progress")).toHaveText("1 / 17 5%");
  await page.reload();
  await expect(page.getByText("Сегодня выполнено")).toBeVisible();
  const capture = async (name: string) => {
    if (process.env.CI || process.env.SAVE_WALKTHROUGH !== "1") return;
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: ".local/screens/" + name + ".png",
      fullPage: true,
    });
  };
  await capture("day-one");
  await page.goto("/me");
  const growth = page.getByRole("region", { name: "Личный прогресс" });
  await expect(growth.locator("strong")).toHaveText("10 XP");
  await expect(growth.locator(".earned")).toHaveText(/Первый шаг/);
  await capture("level-one");
  await page.goto("/leaderboard?s=практикума");
  await expect(
    page.getByText(studyGoal, { exact: true }).first(),
  ).toBeVisible();
});
test("public navigation, Cyrillic search, access control", async ({ page }) => {
  const health = await page.request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(await health.json()).toEqual({ ok: true });
  expect(health.headers()["cache-control"]).toContain("no-store");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Рейтинг" })).toBeVisible();
  await page.goto("/leaderboard?s=алиса");
  await expect(page.getByText("Алиса Миронова")).toBeVisible();
  await page.goto("/forum?s=ПРОПУСК");
  await expect(
    page.getByText("Как вернуться в ритм после пропуска?"),
  ).toBeVisible();
  expect((await api(page, { action: "topic" })).status()).toBe(403);
  await page.goto("/admin");
  await expect(page.getByText("Страница недоступна")).toBeVisible();
});
test("two verified users, custom duration, photo, permissions, forum, reset", async ({
  page,
  browser,
}) => {
  await register(page, email, "Проверка цели");
  await page.goto("/join");
  await page.getByLabel("Цель", { exact: true }).fill(key);
  await page.getByLabel("Ежедневный шаг").fill("Нарисовать эскиз");
  await page.getByLabel("Срок в днях").fill("43");
  await page.getByLabel("Направление развития").selectOption("mind");
  await page.getByLabel("Разрешить фото").check();
  await page.getByText("Продолжить").click();
  await page.getByText("Опубликовать цель").click();
  await expect(page).toHaveURL(/\/p\//);
  const path = new URL(page.url()).pathname;
  const id = path.slice(3);
  for (const day of [0, 2])
    expect(
      (await api(page, { action: "check", day, id, body: "" })).status(),
    ).toBe(400);
  expect(
    (
      await api(
        page,
        { action: "check", day: 1, id, body: "" },
        "https://cross-origin.invalid",
      )
    ).status(),
  ).toBe(403);
  await page.getByText("Отметиться сегодня").click();
  await page.locator("textarea").fill("Сегодня всё получилось!");
  await page.locator("input[type=file]").setInputFiles({
    name: "mark.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 20, height: 20, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer(),
  });
  await page.getByText("Подтвердить выполнение").click();
  await expect(
    page.locator("p.prose").filter({ hasText: "Сегодня всё получилось!" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator("img.photo")
        .evaluate((i: HTMLImageElement) => i.naturalWidth),
    )
    .toBe(20);
  await Promise.all(
    [1, 2].map(() => api(page, { action: "check", day: 1, id, body: "" })),
  );
  expect(
    (await db.query("select * from checkins where goal=$1", [id])).rowCount,
  ).toBe(1);
  expect((await api(page, { action: "vote", id, day: 1 })).status()).toBe(400);
  expect((await api(page, { action: "category", title: key })).status()).toBe(
    400,
  );
  const second = await browser.newPage({
    baseURL: base,
    viewport: { width: 375, height: 800 },
  });
  await register(second, other, "Наблюдатель");
  await second.goto(path);
  await second.getByRole("button", { name: /Поддержать/ }).click();
  await expect(second.getByText(/Ваш голос учтён · 1/)).toBeVisible();
  await second
    .getByRole("textbox", { name: "Комментарий" })
    .fill("Так держать!");
  await second.getByText("Комментировать").click();
  await expect(
    second.locator("p.prose").filter({ hasText: "Так держать!" }),
  ).toBeVisible();
  await page.goto("/forum");
  await page.getByRole("button", { name: "Новая тема" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Заголовок").fill("Тест " + key);
  await dialog.getByLabel("Текст").fill("Начало обсуждения");
  await dialog.getByText("Опубликовать").click();
  await expect(
    page.locator("p.prose").filter({ hasText: "Начало обсуждения" }),
  ).toBeVisible();
  const topic = new URL(page.url()).pathname.slice(7);
  expect(
    (
      await api(second, { action: "remove", kind: "topics", id: topic })
    ).status(),
  ).toBe(400);
  await second.goto("/forum/" + topic);
  await second.getByLabel("Ваш ответ").fill("Готово!");
  await second.getByRole("button", { name: "Ответить" }).click();
  await expect(
    second.locator("p.prose").filter({ hasText: "Готово!" }),
  ).toBeVisible();
  expect(
    (
      await api(second, {
        action: "report",
        kind: "topics",
        id: topic,
        reason: "Проверка",
      })
    ).ok(),
  ).toBeTruthy();
  await second.close();
  await page.goto("/me");
  await page.getByText("Выйти").click();
  await expect(page).toHaveURL(base + "/");
  await page.goto("/forgot");
  await page.getByLabel("Электронная почта").fill(email);
  await page.getByText("Получить ссылку").click();
  await expect.poll(() => !!mail(email, "reset-password")).toBe(true);
  const link = mail(email, "reset-password")!;
  expect(link.startsWith(base + "/")).toBeTruthy();
  await page.goto(link);
  await page.getByLabel("Пароль").fill(password + "new");
  await page.getByText("Сохранить пароль").click();
  await expect(page.getByText(/Пароль изменён/)).toBeVisible();
  await page.goto("/login");
  await page.getByLabel("Электронная почта").fill(email);
  await page.getByLabel("Пароль").fill(password + "new");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByRole("button", { name: "Выйти" })).toBeVisible();
  const growth = page.getByRole("region", { name: "Личный прогресс" });
  await expect(growth.locator("strong")).toHaveText("10 XP");
  await expect(
    growth.locator(".skills div").filter({ hasText: "Знания" }),
  ).toContainText("10 XP");
  await expect(growth.locator(".earned")).toHaveText(/Первый шаг/);
  await page.setViewportSize({ width: 320, height: 820 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  expect((await api(page, { action: "archive", id })).ok()).toBe(true);
  const nextGoal = {
    action: "goal",
    title: key,
    step: "Новый шаг",
    days: 1,
    zone: "UTC",
    voting: true,
    images: false,
  };
  expect(
    (await api(page, { ...nextGoal, direction: "unknown" })).status(),
  ).toBe(400);
  const created = await api(page, { ...nextGoal, direction: "body" });
  expect(created.ok()).toBe(true);
  const nextId = (await created.json()).url.slice(3);
  const sameDay = await api(page, {
    action: "check",
    id: nextId,
    day: 1,
    body: "",
  });
  expect(sameDay.ok()).toBe(true);
  await page.reload();
  await expect(growth.locator("strong")).toHaveText("10 XP");
  await expect(
    growth.locator(".skills div").filter({ hasText: "Форма" }),
  ).toContainText("0 XP");
  await expect(
    page.getByRole("link", { name: /43/ }).filter({ hasText: key }),
  ).toBeVisible();
});
test("admin, shared event, simultaneous requests and archive", async ({
  page,
  browser,
}) => {
  test.skip(
    process.env.ADMIN_EMAILS !== admin,
    "Test-only admin is not configured",
  );
  const existing = await db.query('select 1 from "user" where email=$1', [
    admin,
  ]);
  expect(existing.rowCount).toBe(0);
  users.push(admin);
  await register(page, admin, "Модератор");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Управление" })).toBeVisible();
  const date = new Date().toISOString().slice(0, 10);
  const setup = {
    action: "event",
    title: key,
    days: 7,
    starts: date,
    closes: date,
    zone: "UTC",
    images: false,
    public: true,
    voting: true,
    open: true,
  };
  expect((await api(page, setup)).ok()).toBe(true);
  const event = (
    await db.query("select id from events where title=$1 and days=7", [key])
  ).rows[0].id;
  const guest = await browser.newPage({ baseURL: base });
  const player = "third-" + email;
  users.push(player);
  await register(guest, player, "Участник события");
  const r = await api(guest, {
    action: "goal",
    title: "Пройти событие",
    step: "Практиковаться",
    days: 7,
    zone: "UTC",
    images: false,
    voting: true,
    event,
  });
  expect(r.ok()).toBe(true);
  const id = (await r.json()).url.slice(3);
  const res = await Promise.all(
    [1, 2].map(() =>
      api(guest, { action: "check", id, day: 1, body: "Общий старт" }),
    ),
  );
  expect(res.every((x) => x.ok())).toBe(true);
  expect(
    (await db.query("select * from checkins where goal=$1", [id])).rowCount,
  ).toBe(1);
  const uid = (await db.query("select uid from goals where id=$1", [id]))
    .rows[0].uid;
  expect((await api(page, { ...setup, id: event, days: 3 })).ok()).toBe(false);
  expect((await api(page, { action: "block", uid, block: true })).ok()).toBe(
    true,
  );
  expect((await api(guest, { action: "archive", id })).status()).toBe(403);
  expect((await api(page, { action: "block", uid, block: false })).ok()).toBe(
    true,
  );
  expect((await api(guest, { action: "archive", id })).ok()).toBe(true);
  await guest.close();
});
