import fs from "node:fs";
import path from "node:path";
import { brandDir, env } from "./env";

export type BrandFile =
  | "sentient.woff2"
  | "quicksand.woff2"
  | "otter-standing.svg"
  | "otter-welcome.png"
  | "otter-thoughtful.png"
  | "otter-goodbye.png";

export type OtterPose = "welcome" | "thoughtful" | "goodbye" | "standing";

const cache = new Map<string, string>();
const TYPES: Record<string, string> = { ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };

/**
 * Sentient (the display serif) comes from Fontshare and isn't kept in the repo:
 * the engine downloads it into the data folder on its first content sync.
 */
const fontsDir = () => path.join(env.dataDir, "fonts");
const SENTIENT_CSS = "https://api.fontshare.com/v2/css?f[]=sentient@1&display=swap";

function brandPath(file: BrandFile): string | null {
  for (const dir of [fontsDir(), brandDir()]) {
    const p = path.join(dir, file);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export const hasBrandFile = (file: BrandFile) => brandPath(file) !== null;

/** Downloads Sentient from Fontshare when it's missing. Slides fall back to Georgia until it's there. */
export async function ensureFonts(): Promise<boolean> {
  if (hasBrandFile("sentient.woff2")) return true;
  const css = await (await fetch(SENTIENT_CSS, { signal: AbortSignal.timeout(30_000) })).text();
  const url = css.match(/url\('([^']+\.woff2)'\)/)?.[1];
  if (!url) throw new Error("Fontshare's stylesheet for Sentient has no woff2 file.");
  const res = await fetch(url.startsWith("//") ? `https:${url}` : url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`Fontshare answered ${res.status} for Sentient.`);
  fs.mkdirSync(fontsDir(), { recursive: true });
  const tmp = path.join(fontsDir(), `sentient.woff2.${process.pid}`);
  fs.writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
  fs.renameSync(tmp, path.join(fontsDir(), "sentient.woff2"));
  cache.delete("sentient.woff2");
  return true;
}

/** Tuloma's fonts and otter as data URIs, read once from assets/brand (or the data folder for downloaded fonts). */
export function brandDataUri(file: BrandFile): string {
  const hit = cache.get(file);
  if (hit) return hit;
  const p = brandPath(file);
  if (!p) throw new Error(`${file} is missing. Run: npm run engine -- sync`);
  const uri = `data:${TYPES[path.extname(file)]};base64,${fs.readFileSync(p).toString("base64")}`;
  cache.set(file, uri);
  return uri;
}

export const otter = (pose: OtterPose): string =>
  brandDataUri(pose === "standing" ? "otter-standing.svg" : (`otter-${pose}.png` as BrandFile));

/** The app's own palette, sampled from its word-card screen. */
export const PALETTE = {
  paper: "#efe4d3",
  card: "#fffcf7",
  ink: "#3f372f",
  muted: "#7a6f64",
  /** The app's progress-dot terracotta. Used only where the app uses it: progress. */
  accent: "#d98c6a",
  dotOff: "#d8d0c4",
};
