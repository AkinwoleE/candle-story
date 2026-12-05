import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const browser = await chromium.launch({ channel: "chrome", headless: true });
await mkdir("/agent/repos/candle-story/docs/screenshots", { recursive: true });
await mkdir("/opt/cursor/artifacts", { recursive: true });

async function shot(theme) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  await page.addInitScript((value) => localStorage.setItem("candle-theme", value), theme);
  await page.goto("http://localhost:3110/", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Bitcoin BTC" }).waitFor();
  const text = await page.locator("body").innerText();
  const sellers = await page.locator("[data-featured-sellers]").innerText();
  const levels = await page.locator("[data-featured-levels]").innerText();
  const token = await page.locator("[data-featured-token]").getAttribute("data-featured-token");
  const outline = await page.locator("img[alt='Spark the purple gecko waving hello']").evaluate((el) => getComputedStyle(el).filter);
  await page.screenshot({ path: `/agent/repos/candle-story/docs/screenshots/landing-${theme}.png`, fullPage: false });
  await page.screenshot({ path: `/opt/cursor/artifacts/landing-${theme}-btc.png` });
  return {
    theme,
    errors,
    token,
    hasBitcoin: text.includes("Bitcoin"),
    hasBtc: text.includes("BTC"),
    hasBonk: /bonk/i.test(text),
    sellers,
    levels,
    outline: outline.slice(0, 80),
  };
}

const dark = await shot("dark");
const light = await shot("light");
console.log(JSON.stringify({ dark, light }, null, 2));
await browser.close();
