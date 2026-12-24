import { test, expect } from "@playwright/test";

test("Мобильная вёрстка и черновик в новой вкладке", async ({
  page,
  context,
}) => {
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    for (const path of [
      "/",
      "/feed",
      "/forum",
      "/leaderboard?sort=votes",
      "/rules",
      "/join",
      "/login",
    ]) {
      await page.goto(path);
      await expect(page.locator("header")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        path,
      ).toBeLessThanOrEqual(width);
      if (path.includes("votes"))
        await expect(page.locator(".score").first()).toBeVisible();
    }
  }
  await page.goto("/join");
  await page.getByLabel("Цель", { exact: true }).fill("Прочитать книгу");
  await page.getByLabel("Ежедневный шаг").fill("Читать по 15 страниц");
  await page.getByLabel("Срок в днях").fill("27");
  await page.getByLabel("Направление развития").selectOption("mind");
  await page.getByRole("button", { name: "Продолжить" }).click();
  const another = await context.newPage();
  await another.goto("/join");
  await expect(another.getByLabel("Срок в днях")).toHaveValue("27");
  await expect(another.getByLabel("Направление развития")).toHaveValue("mind");
  await expect(another.getByLabel("Цель", { exact: true })).toHaveValue(
    "Прочитать книгу",
  );
  await another.close();
});
