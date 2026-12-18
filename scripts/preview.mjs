import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
await mkdir(".local/screens", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  page.on("pageerror", (err) => console.error(err.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 240));
  });
  for (const width of [1440, 390, 820, 320]) {
    await page.setViewportSize({ width, height: width > 900 ? 1000 : 844 });
    const res = await page.goto("http://127.0.0.1:3100/", {
      waitUntil: "networkidle",
    });
    console.log(
      res.status(),
      width,
      await page.evaluate(() => document.documentElement.scrollWidth),
    );
    await page.screenshot({
      path: ".local/screens/overview-" + width + ".png",
    });
  }
} finally {
  await browser.close();
}
