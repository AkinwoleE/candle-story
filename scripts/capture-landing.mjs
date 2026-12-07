// Internal: screenshot the landing page and dashboard for docs. Not part of the app.
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const docs = "/agent/repos/candle-story/docs/screenshots";
await mkdir(docs, { recursive: true });
await mkdir("/opt/cursor/artifacts", { recursive: true });

async function landing(theme) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  await page.addInitScript((value) => localStorage.setItem("candle-theme", value), theme);
  await page.goto("http://localhost:3110/", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: /Every candle has a story/ }).waitFor();
  const charts = await page.locator("svg, canvas, [data-featured-token]").count();
  const text = await page.locator("body").innerText();
  const outline = await page.locator("img[alt='Spark the purple gecko waving hello']").evaluate((el) => getComputedStyle(el).filter);
  await page.screenshot({ path: `${docs}/landing-${theme}.png` });
  await page.screenshot({ path: `/opt/cursor/artifacts/landing-${theme}.png` });
  return {
    theme,
    errors,
    charts,
    featured: /featured tape|order block|sample bitcoin/i.test(text),
    outline: outline.slice(0, 40),
  };
}

const dark = await landing("dark");
const light = await landing("light");

const app = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const appErrors = [];
app.on("pageerror", (err) => appErrors.push(String(err)));
await app.addInitScript(() => localStorage.setItem("candle-theme", "dark"));
await app.goto("http://localhost:3110/app", { waitUntil: "networkidle" });
await app.getByText("Resistance", { exact: false }).first().waitFor({ timeout: 20000 });
const input = await app.locator("#token").inputValue();
const levels = await app.locator("[data-level-labels]").innerText();
const sellers = await app.locator("#sellers").innerText();
await app.screenshot({ path: `${docs}/dashboard-grid.png` });
await app.screenshot({ path: "/opt/cursor/artifacts/dashboard-btc.png" });

console.log(JSON.stringify({ dark, light, app: { appErrors, input, levels, sellers: sellers.slice(0, 280) } }, null, 2));
await browser.close();
