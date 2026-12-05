import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { unzipSync } from "fflate";
import { pinyin } from "pinyin-pro";
import { contentDir, env } from "./env";
import { getSetting, getWords, log, replaceWordBank, setSetting } from "./db";
import { ensureFonts } from "./brand";
import { LANGS, type Lang, type Theme, type Word } from "./types";

/**
 * Keeps the studio's words, art and audio identical to the app's by reading
 * the same manifest and packs the app downloads. Packs are only fetched when
 * their checksum changes, verified, unpacked into a temporary folder and then
 * swapped in, so a failed download never leaves half a language behind.
 */

/** The app names Chinese "zh-CN"; the studio uses "zh". */
const PACK_KEY: Record<Lang, string> = { en: "en", es: "es", fr: "fr", de: "de", sv: "sv", ar: "ar", zh: "zh-CN" };

interface PackRef { url: string; sha256: string }
interface Manifest {
  content_version: string;
  shared_pack: PackRef;
  languages: Record<string, { name: string; pack: PackRef }>;
}
interface LocEntry { text: string; audio: string }
interface Localization { language: string; concepts: Record<string, LocEntry> }
interface Lesson { id: string; order: number; title: string; concepts: string[] }
interface Concept { id: string; illustration: string }

const TIMEOUT = 60_000;

async function fetchWithTimeout(url: string): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { "cache-control": "no-cache" } });
    if (!res.ok) throw new Error(`${url} answered ${res.status}`);
    return res;
  } finally {
    clearTimeout(t);
  }
}

async function installPack(key: string, pack: PackRef): Promise<void> {
  const buf = Buffer.from(await (await fetchWithTimeout(pack.url)).arrayBuffer());
  const sha = createHash("sha256").update(buf).digest("hex");
  if (sha !== pack.sha256) throw new Error(`The ${key} pack failed its checksum, so it was not installed.`);
  const root = contentDir();
  const tmp = path.join(root, `.${key}-${Date.now()}`);
  const files = unzipSync(new Uint8Array(buf));
  for (const [name, data] of Object.entries(files)) {
    if (name.endsWith("/")) continue;
    const out = path.resolve(tmp, name);
    if (!out.startsWith(tmp + path.sep)) throw new Error(`The ${key} pack contains an unsafe path: ${name}`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, data);
  }
  const dest = path.join(root, key);
  const old = `${dest}.old-${Date.now()}`;
  if (fs.existsSync(dest)) fs.renameSync(dest, old);
  fs.renameSync(tmp, dest);
  fs.rmSync(old, { recursive: true, force: true });
}

/**
 * Chinese words get tone-marked pinyin for parents who don't read characters.
 * Entries that list variants ("外婆 / 姥姥 / 奶奶") keep their separators.
 */
export function pinyinFor(text: string): string {
  return text
    .split(/\s*[/／、，,]\s*/)
    .map((part) => {
      const syllables = pinyin(part, { type: "array", nonZh: "removed" }).filter(Boolean);
      // Learner material spaces every syllable ("wǒ è le"); joined pinyin is unreadable for parents.
      return syllables.join(" ");
    })
    .filter(Boolean)
    .join(" / ");
}

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}

/** Builds themes (the app's lessons) and words from installed packs. */
function buildWordBank(): { themes: Theme[]; words: Word[]; missing: string[] } {
  const root = contentDir();
  const lessons = readJson<{ lessons: Lesson[] }>(path.join(root, "shared", "curriculum", "lessons.json")).lessons;
  const conceptsFile = path.join(root, "shared", "curriculum", "concepts.json");
  const concepts = new Map(
    (fs.existsSync(conceptsFile) ? readJson<{ concepts: Concept[] }>(conceptsFile).concepts : []).map((c) => [c.id, c]),
  );
  const loc = Object.fromEntries(
    LANGS.map((l) => [l, readJson<Localization>(path.join(root, PACK_KEY[l], "localization.json")).concepts]),
  ) as Record<Lang, Record<string, LocEntry>>;

  const themes: Theme[] = [];
  const words: Word[] = [];
  const seen = new Set<string>();
  const missing: string[] = [];
  for (const lesson of [...lessons].sort((a, b) => a.order - b.order)) {
    const names = Object.fromEntries(LANGS.map((l) => [l, loc[l][lesson.title]?.text ?? lesson.id])) as Record<Lang, string>;
    themes.push({ id: lesson.id, sort: lesson.order, names });
    lesson.concepts.forEach((id, i) => {
      if (seen.has(id)) return;
      const entries = LANGS.map((l) => loc[l][id]);
      if (entries.some((e) => !e?.text)) { missing.push(id); return; }
      seen.add(id);
      const illustration = (concepts.get(id)?.illustration ?? `illustrations/${id}.svg`).replace(/^\/+/, "");
      words.push({
        id,
        theme: lesson.id,
        sort: i,
        image: illustration,
        words: Object.fromEntries(LANGS.map((l, k) => [l, entries[k].text])) as Record<Lang, string>,
        audio: Object.fromEntries(LANGS.filter((l, k) => entries[k].audio).map((l, k) => [l, `${PACK_KEY[l]}/${loc[l][id].audio}`])) as Partial<Record<Lang, string>>,
        pinyin: pinyinFor(loc.zh[id].text),
      });
    });
  }
  return { themes, words, missing };
}

export interface SyncResult { version: string; installed: string[]; wordsChanged: boolean; words: number }

/** Checks the manifest and installs whatever changed. Returns what it did. */
export async function syncContent(): Promise<SyncResult> {
  await ensureFonts().catch((e) => log("warn", `Couldn't download the Sentient font (slides use Georgia until then): ${e instanceof Error ? e.message : e}`));
  const manifest = (await (await fetchWithTimeout(env.contentManifestUrl)).json()) as Manifest;
  fs.mkdirSync(contentDir(), { recursive: true });
  const applied = JSON.parse(getSetting("content_packs") || "{}") as Record<string, string>;
  const wanted: [string, PackRef][] = [["shared", manifest.shared_pack]];
  for (const l of LANGS) {
    const entry = manifest.languages[PACK_KEY[l]];
    if (!entry) throw new Error(`The app's content has no ${PACK_KEY[l]} pack.`);
    wanted.push([PACK_KEY[l], entry.pack]);
  }
  const installed: string[] = [];
  for (const [key, pack] of wanted) {
    if (applied[key] === pack.sha256 && fs.existsSync(path.join(contentDir(), key))) continue;
    await installPack(key, pack);
    applied[key] = pack.sha256;
    setSetting("content_packs", JSON.stringify(applied));
    installed.push(key);
  }

  const { themes, words, missing } = buildWordBank();
  if (missing.length) log("warn", `${missing.length} words are missing a translation in the app's content and were left out: ${missing.slice(0, 8).join(", ")}${missing.length > 8 ? "…" : ""}`);
  const digest = createHash("sha256").update(JSON.stringify({ themes, words })).digest("hex");
  const wordsChanged = digest !== getSetting("wordbank_digest");
  if (wordsChanged) {
    replaceWordBank(themes, words);
    setSetting("wordbank_digest", digest);
    setSetting("wordbank_source", "app");
  }
  setSetting("content_version", manifest.content_version);
  setSetting("content_synced_at", new Date().toISOString());
  if (installed.length || wordsChanged) {
    log("info", `Synced the app's content ${manifest.content_version}: ${words.length} words in ${themes.length} lessons${installed.length ? `, updated ${installed.join(", ")}` : ""}.`);
  }
  return { version: manifest.content_version, installed, wordsChanged, words: words.length };
}

/** Absolute path to a word's audio file, if the pack has one. */
export function audioFile(rel: string | undefined): string | null {
  if (!rel) return null;
  const file = path.resolve(contentDir(), rel);
  return file.startsWith(contentDir() + path.sep) && fs.existsSync(file) ? file : null;
}

const SIX_HOURS = 6 * 3600_000;
const LOCK_STALE = 15 * 60_000;

/**
 * Syncs on start when there's no content or the last check is old, then every
 * six hours. A lock file keeps two engine processes (say, a service and an
 * MCP client that started its own) from unpacking the same pack at once.
 */
export function startContentSync() {
  const lock = path.join(env.dataDir, "sync.lock");
  async function run() {
    fs.mkdirSync(env.dataDir, { recursive: true });
    try {
      if (Date.now() - fs.statSync(lock).mtimeMs < LOCK_STALE) return;
      fs.rmSync(lock, { force: true });
    } catch { /* no lock */ }
    let fd: number;
    try { fd = fs.openSync(lock, "wx"); } catch { return; }
    try {
      await syncContent();
      setSetting("last_content_check", new Date().toISOString());
    } catch (e) {
      log("error", `Content sync failed: ${e instanceof Error ? e.message : e}`);
    } finally {
      fs.closeSync(fd);
      fs.rmSync(lock, { force: true });
    }
  }
  const last = getSetting("last_content_check");
  if (!getWords().length || !last || Date.now() - new Date(last).getTime() > SIX_HOURS) void run();
  setInterval(() => void run(), SIX_HOURS).unref();
}
