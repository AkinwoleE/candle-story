// Internal: check the pro desk overlays in a browser. Not part of the app.
import { chromium } from "playwright";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (err) => errors.push(String(err)));
await page.addInitScript(() => localStorage.setItem("candle-theme", "light"));
await page.goto("http://localhost:3100/", { waitUntil: "networkidle" });
const fonts = await page.evaluate(() => {
  const h1 = getComputedStyle(document.querySelector("h1"));
  const h2 = getComputedStyle(document.querySelector("h2"));
  const body = getComputedStyle(document.body);
  return {
    h1: h1.fontFamily,
    h1w: h1.fontWeight,
    h2: h2.fontFamily,
    h2w: h2.fontWeight,
    body: body.fontFamily,
    fredoka: getComputedStyle(document.body).getPropertyValue("--font-fredoka"),
    nunito: getComputedStyle(document.body).getPropertyValue("--font-nunito"),
  };
});

await page.goto("http://localhost:3100/app", { waitUntil: "networkidle" });
await page.getByRole("button", { name: /The score/ }).waitFor();
const card = page.locator("article").filter({ hasText: "The score" }).first();
const before = await card.evaluate((el) => getComputedStyle(el).transform);
await card.hover();
await page.waitForTimeout(400);
const after = await card.evaluate((el) => getComputedStyle(el).transform);
const modalAfterHover = await page.locator("[role=dialog]").count();
await card.getByRole("button").click();
await page.waitForTimeout(200);
const modal = page.locator("[role=dialog]");
const modalBox = await modal.evaluate((el) => {
  const style = getComputedStyle(el);
  const backdrop = el.parentElement?.querySelector("button[aria-label='Close card']");
  const backStyle = backdrop ? getComputedStyle(backdrop) : null;
  return {
    z: style.zIndex,
    position: style.position,
    overflow: style.overflowY,
    bg: style.backgroundColor,
    backdrop: backStyle ? { position: backStyle.position, filter: backStyle.backdropFilter || backStyle.webkitBackdropFilter, bg: backStyle.backgroundColor } : null,
    bodyOverflow: getComputedStyle(document.body).overflow,
  };
});

await page.keyboard.press("Escape");
await page.waitForTimeout(200);
const modalAfterEsc = await page.locator("[role=dialog]").count();

const tour = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await tour.goto("http://localhost:3100/app", { waitUntil: "networkidle" });
await tour.locator("[data-spark-sprite]").waitFor();
const samples = [];
const started = Date.now();
for (const mark of [80, 500, 1200, 2200, 2800]) {
  const wait = mark - (Date.now() - started);
  if (wait > 0) await tour.waitForTimeout(wait);
  const transform = await tour.locator("[data-spark-sprite]").evaluate((el) => getComputedStyle(el).transform);
  samples.push({ t: Date.now() - started, transform });
}
const unique = new Set(samples.map((s) => s.transform));

console.log(JSON.stringify({ errors, fonts, before, after, modalAfterHover, modalBox, modalAfterEsc, samples, unique: unique.size }, null, 2));
await browser.close();
