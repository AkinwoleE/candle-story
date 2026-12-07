// Internal: capture the desk screenshots used in the README. Not part of the app.
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";

await mkdir("docs/screenshots", { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 960 },
  deviceScaleFactor: 1,
  permissions: ["clipboard-read", "clipboard-write"],
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});

await page.goto("http://localhost:3000", { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "BONK" }).waitFor();
await page.screenshot({ path: "docs/screenshots/desk-desktop.png" });

await page.locator("#chart").scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
await page.locator("#chart").screenshot({ path: "docs/screenshots/chart.png" });

const chart = await page.locator("#chart").boundingBox();
if (!chart) throw new Error("chart missing");
await page.mouse.move(chart.x + chart.width * 0.62, chart.y + 240);
await page.mouse.wheel(0, -240);
await page.waitForTimeout(300);
await page.locator("#chart").screenshot({ path: "docs/screenshots/chart-zoom.png" });

await page.getByRole("button", { name: "Reset zoom" }).click();
await page.waitForTimeout(200);
await page.getByRole("button", { name: /Largest down candle/ }).click();
await page.waitForTimeout(400);
await page.locator("#chart").screenshot({ path: "docs/screenshots/chart-moment.png" });
await page.mouse.click(chart.x + chart.width * 0.45, chart.y + 220);

await page.getByRole("button", { name: "Copy text" }).first().click();
const copied = await page.evaluate(() => navigator.clipboard.readText());
if (!copied.includes("Data by CoinGecko")) throw new Error(`copy failed: ${copied.slice(0, 80)}`);

const png = page.waitForEvent("download", { timeout: 15000 });
await page.getByRole("button", { name: "PNG 1080" }).first().click();
const pngFile = await png;
await pngFile.saveAs("/tmp/candle-headline.png");

await page.locator("#sellers").screenshot({ path: "docs/screenshots/sellers.png" });
await page.locator("#news").screenshot({ path: "docs/screenshots/news.png" });
await page.locator("#moved").screenshot({ path: "docs/screenshots/moved.png" });
await page.locator("#post").screenshot({ path: "docs/screenshots/post.png" });

const downloadPromise = page.waitForEvent("download", { timeout: 70000 });
await page.getByRole("button", { name: "Save 16:9" }).click();
await page.getByRole("dialog").waitFor();
const download = await downloadPromise;
const videoPath = `/tmp/${download.suggestedFilename()}`;
await download.saveAs(videoPath);
const probe = execFileSync(
  "ffprobe",
  ["-v", "error", "-show_entries", "stream=codec_name,width,height", "-of", "default=nw=1", videoPath],
  { encoding: "utf8" },
);
if (!/codec_name=/.test(probe)) throw new Error(probe || "ffprobe returned no stream");

await page.getByRole("button", { name: "Close" }).click().catch(() => {});
await page.locator("#token").fill("wif");
await page.getByRole("button", { name: /dogwifhat/ }).click();
await page.getByRole("heading", { name: "WIF" }).waitFor();

const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
});
const phone = await mobile.newPage();
await phone.goto("http://localhost:3000", { waitUntil: "networkidle" });
await phone.getByRole("heading", { name: "BONK" }).waitFor();
await phone.screenshot({ path: "docs/screenshots/mobile.png" });
await phone.locator("#chart").screenshot({ path: "docs/screenshots/mobile-chart.png" });

console.log(JSON.stringify({ errors, copied: copied.slice(0, 90), video: download.suggestedFilename(), probe }, null, 2));
await browser.close();
