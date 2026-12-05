import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser } from "playwright";
import { assetsDir } from "../env";
import type { DeckPlan } from "../decks/build";
import { SIZES, deckHtml, sheetHtml, type Size } from "./templates";
import { renderReel } from "./video";

let browser: Browser | null = null;
let queue: Promise<unknown> = Promise.resolve();

async function getBrowser(): Promise<Browser> {
  if (browser?.isConnected()) return browser;
  browser = await chromium.launch();
  return browser;
}

export async function closeBrowser() {
  await browser?.close().catch(() => {});
  browser = null;
}

/** One render at a time: Chromium is shared and the machine has other work to do. */
function serial<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
}

/** Illustrations from the app's shared pack, inlined so the page needs no file access. */
function resolveImage(rel: string): string {
  const file = path.resolve(assetsDir(), rel);
  if (!file.startsWith(assetsDir() + path.sep)) throw new Error(`Bad image path ${rel}`);
  const type = file.endsWith(".svg") ? "image/svg+xml" : file.endsWith(".png") ? "image/png" : "image/jpeg";
  return `data:${type};base64,${fs.readFileSync(file).toString("base64")}`;
}

async function renderSize(plan: DeckPlan, size: Size, dir: string): Promise<string[]> {
  const { w, h } = SIZES[size];
  const page = await (await getBrowser()).newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  try {
    await page.setContent(deckHtml(plan.slides, size, resolveImage), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    const fontsOk = await page.evaluate(() => document.fonts.check('40px "Sentient"') && document.fonts.check('40px "Quicksand"'));
    if (!fontsOk) throw new Error("Tuloma's fonts did not load.");
    await page.evaluate(() => (window as unknown as { __fit: () => void }).__fit());
    const broken = await page.evaluate(() => Array.from(document.images).filter((i) => !i.complete || i.naturalWidth === 0).length);
    if (broken) throw new Error(`${broken} images did not load.`);
    const files: string[] = [];
    const sections = page.locator("section.slide");
    for (let i = 0; i < (await sections.count()); i++) {
      const name = `${size}-${String(i + 1).padStart(2, "0")}.jpg`;
      await sections.nth(i).screenshot({ path: path.join(dir, name), type: "jpeg", quality: 92 });
      files.push(name);
    }
    return files;
  } finally {
    await page.close();
  }
}

async function renderSheet(dir: string, files: string[], title: string): Promise<string> {
  const page = await (await getBrowser()).newPage({ viewport: { width: 1240, height: 800 }, deviceScaleFactor: 1 });
  try {
    const images = files.map((f) => `data:image/jpeg;base64,${fs.readFileSync(path.join(dir, f)).toString("base64")}`);
    await page.setContent(sheetHtml(images, title), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    const name = "sheet.jpg";
    await page.screenshot({ path: path.join(dir, name), type: "jpeg", quality: 85, fullPage: true });
    return name;
  } finally {
    await page.close();
  }
}

export interface Rendered { tiktok: string[]; instagram: string[]; sheet: string; video?: string }

export function renderDeck(plan: DeckPlan, sizes: Size[], dir: string, sheetTitle: string): Promise<Rendered> {
  return serial(async () => {
    fs.mkdirSync(dir, { recursive: true });
    const out: Rendered = { tiktok: [], instagram: [], sheet: "" };
    for (const size of sizes) out[size] = await renderSize(plan, size, dir);
    out.sheet = await renderSheet(dir, out.tiktok.length ? out.tiktok : out.instagram, sheetTitle);
    return out;
  });
}

/** A listen-and-repeat reel: the TikTok slides with the app's voice saying each word twice. */
export function renderListenReel(plan: DeckPlan, audio: string[], dir: string, sheetTitle: string): Promise<Rendered> {
  return serial(async () => {
    fs.mkdirSync(dir, { recursive: true });
    const tiktok = await renderSize(plan, "tiktok", dir);
    const video = "reel.mp4";
    await renderReel(tiktok.map((f) => path.join(dir, f)), audio, path.join(dir, video));
    const sheet = await renderSheet(dir, tiktok, sheetTitle);
    return { tiktok, instagram: [], sheet, video };
  });
}
