// Internal: check fonts, hover, the modal, and Spark motion. Not part of the app.
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const out = "/workspace/docs/screenshots";
await mkdir(out, { recursive: true });
const shots = "/opt/cursor/artifacts";
await mkdir(shots, { recursive: true });

const dark = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await dark.addInitScript(() => localStorage.setItem("candle-theme", "dark"));
await dark.goto("http://localhost:3100/", { waitUntil: "networkidle" });
const darkFilter = await dark.locator("img[alt='Spark the purple gecko waving hello']").evaluate((el) => getComputedStyle(el).filter);
await dark.screenshot({ path: `${out}/landing-dark.png` });
await dark.screenshot({ path: `${shots}/landing-dark-outline.png` });

const light = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await light.addInitScript(() => localStorage.setItem("candle-theme", "light"));
await light.goto("http://localhost:3100/", { waitUntil: "networkidle" });
const lightFilter = await light.locator("img[alt='Spark the purple gecko waving hello']").evaluate((el) => getComputedStyle(el).filter);

const app = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
app.on("pageerror", (err) => errors.push(String(err)));
await app.addInitScript(() => localStorage.setItem("candle-theme", "dark"));
await app.goto("http://localhost:3100/app", { waitUntil: "networkidle" });
await app.getByText("Resistance", { exact: false }).first().waitFor({ timeout: 20000 });
await app.waitForTimeout(800);
const layout = await app.evaluate(() => {
  const grid = document.querySelector("main .grid");
  const columns = grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length : 0;
  return {
    columns,
    scroll: document.documentElement.scrollHeight,
    inner: window.innerHeight,
    cards: document.querySelectorAll("main article").length,
  };
});
const labelsBefore = await app.locator("[data-level-labels]").innerText();
const resistance = app.getByRole("button", { name: "Resistance" });
await resistance.click();
await app.waitForTimeout(200);
const resistanceOff = await resistance.getAttribute("aria-pressed");
const labelsMid = await app.locator("[data-level-labels]").innerText();
await app.getByRole("button", { name: "Order blocks" }).click();
const blocksOff = await app.getByRole("button", { name: "Order blocks" }).getAttribute("aria-pressed");
await app.getByRole("button", { name: "Clean" }).click();
const clean = await app.locator("[data-level-labels]").innerText();
await app.getByRole("button", { name: "Pro view" }).click();
await app.waitForTimeout(400);
const pro = await app.locator("[data-level-labels]").innerText();
const notes = await app.locator("[data-analyst-notes]").first().innerText();
await app.screenshot({ path: `${out}/dashboard-grid.png`, fullPage: false });
await app.screenshot({ path: `${shots}/dense-desk.png` });
await app.locator("[data-level-labels]").scrollIntoViewIfNeeded();
await app.screenshot({ path: `${out}/chart-overlays.png` });
await app.screenshot({ path: `${shots}/chart-overlays.png` });
await app.mouse.wheel(0, 700);
await app.waitForTimeout(200);
const scrolled = await app.evaluate(() => window.scrollY);

console.log(JSON.stringify({
  errors,
  darkFilter,
  lightFilter,
  layout,
  labelsBefore,
  resistanceOff,
  labelsMid,
  blocksOff,
  clean,
  pro,
  notes,
  scrolled,
}, null, 2));
await browser.close();
