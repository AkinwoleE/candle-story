// Internal: screenshot Spark, the desk, and the export preview for docs. Not part of the app.
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

await mkdir("docs/screenshots", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });

const light = await browser.newPage({ viewport: { width: 1440, height: 960 } });
await light.addInitScript(() => localStorage.setItem("candle-theme", "light"));
await light.goto("http://localhost:3100", { waitUntil: "networkidle" });
await light.getByRole("heading", { name: /Every candle/ }).waitFor();
await light.screenshot({ path: "docs/screenshots/landing-light.png" });

const dark = await browser.newPage({ viewport: { width: 1440, height: 960 } });
await dark.addInitScript(() => localStorage.setItem("candle-theme", "dark"));
await dark.goto("http://localhost:3100", { waitUntil: "networkidle" });
await dark.getByRole("heading", { name: /Every candle/ }).waitFor();
await dark.screenshot({ path: "docs/screenshots/landing-dark.png" });

const app = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await app.addInitScript(() => {
  localStorage.setItem("candle-theme", "dark");
  localStorage.setItem("candle-spark-tour", "done");
  localStorage.setItem("candle-spark-off", "1");
});
await app.goto("http://localhost:3100/app", { waitUntil: "networkidle" });
await app.getByRole("button", { name: "Build the story" }).waitFor();
await app.waitForTimeout(1200);
await app.screenshot({ path: "docs/screenshots/dashboard-grid.png" });
await app.getByRole("button", { name: /The score/ }).hover();
await app.waitForTimeout(400);
await app.screenshot({ path: "docs/screenshots/card-hover.png" });

const tour = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await tour.addInitScript(() => localStorage.setItem("candle-theme", "light"));
await tour.goto("http://localhost:3100/app", { waitUntil: "networkidle" });
await tour.getByText("I'm Spark").waitFor();
await tour.screenshot({ path: "docs/screenshots/spark-popup.png" });

await app.keyboard.press("Escape");
await app.getByRole("button", { name: "Build the story" }).click();
await app.getByText("Live preview").waitFor({ timeout: 15000 });
await app.waitForTimeout(1500);
await app.screenshot({ path: "docs/screenshots/export-preview.png" });

console.log("shots ok");
await browser.close();
