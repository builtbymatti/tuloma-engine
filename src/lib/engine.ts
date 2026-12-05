import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { decksDir, env, fileUrl } from "./env";
import { getDeck as dbGetDeck, getSetting, getThemes, getWords, listDecks as dbListDecks, postsFor, saveDeck } from "./db";
import { audioFile } from "./content";
import { LANG_NAMES } from "./lang";
import { LANGS, type Lang } from "./types";
import { SpecError, buildDeck, buildReelDeck, type DeckPlan } from "./decks/build";
import { REPEAT_AT, closest, usedHooks, type UsedHook } from "./decks/hooks";
import { WRITING_BRIEF } from "./decks/brief";
import { LISTS } from "./decks/lists";
import { DeckSpec, ReelSpec } from "./decks/schema";
import { renderDeck, renderListenReel, type Rendered } from "./render/render";

/**
 * The engine's whole surface. The HTTP API and the MCP server are thin
 * wrappers around these functions, so Hermes, scripts and people all get the
 * same behaviour.
 */

export interface DeckResult {
  id: string;
  type: string;
  createdAt: string;
  target: Lang;
  home: Lang;
  audience: Lang;
  lesson?: string;
  list?: string;
  words: string[];
  slides: number;
  /** URLs served by the engine (public when PUBLIC_BASE_URL is set), in posting order. */
  media: { tiktok: string[]; instagram: string[]; video?: string; sheet: string };
  /** The same files on this machine. The engine uploads these to Blotato itself when posting. */
  files: { dir: string; tiktok: string[]; instagram: string[]; video?: string; sheet: string };
  caption: { instagram: string; tiktok: string };
  tiktokTitle: string;
  altText: string;
  /** Slide 1's headline. */
  hook: string;
  /** Which parts were written by the caller; the rest came from templates. */
  written: { hook: boolean; script: boolean };
  notes: string[];
}

const STRATEGY = {
  reference: "Conversion. One word per slide from the app, saveable, searchable. Post this most (about 3 of every 5 posts). Rotate the language pair.",
  callout: "Highest intent. 'If you speak X at home and your kid starts preschool soon' plus ten day-one words. One per language combination; pin the best.",
  story: "Reach. Second-person family story, app on slide 2, punchline last, no hard call to action. About 1 in 5 posts.",
  manifesto: "Shares and comments. What Tuloma refused to add. Brand play, weak on installs. At most once every two weeks.",
  reel: "Video. The same word cards with the app's own voice saying each word twice. Good for TikTok and Reels reach.",
};

export function overview() {
  const themes = getThemes();
  const words = getWords();
  return {
    contentVersion: getSetting("content_version"),
    words: words.length,
    languages: LANGS.map((l) => ({ code: l, name: LANG_NAMES.en[l], native: LANG_NAMES[l][l] })),
    deckTypes: STRATEGY,
    rules: [
      "You write the hook on every deck and the script on every story (see writing). The engine keeps the app's words, the layout and the captions.",
      "Slide 1 names a person and makes a promise; it is not about the app.",
      "6 to 8 slides. The app is named once, late. The only call to action on a slide is 'save this'.",
      "The caption carries the install line and the search keywords; the engine writes both.",
      "Instagram gets the 4:5 images, TikTok the 9:16 ones. TikTok photo posts get an automatic sound.",
      "Show the contact sheet to the team and post only after a yes, unless the team turned on autopilot.",
    ],
    writing: WRITING_BRIEF,
    lists: Object.fromEntries(Object.entries(LISTS).map(([k, v]) => [k, v.topic.en])),
    lessons: themes.map((t) => ({ id: t.id, number: t.sort, name: t.names.en, freeInApp: t.sort <= 3 })),
    publicBaseUrl: env.publicBaseUrl || null,
  };
}

export function findWords(opts: { query?: string; lesson?: string; limit?: number }) {
  const q = opts.query?.trim().toLowerCase();
  const themes = new Map(getThemes().map((t) => [t.id, t.names.en]));
  const hits = getWords().filter((w) =>
    (!opts.lesson || w.theme === opts.lesson) &&
    (!q || w.id.includes(q) || Object.values(w.words).some((v) => v.toLowerCase().includes(q))));
  return hits.slice(0, Math.min(opts.limit ?? 40, 100)).map((w) => ({
    id: w.id,
    lesson: w.theme,
    lessonName: themes.get(w.theme),
    words: w.words,
    pinyin: w.pinyin,
    recordedIn: Object.keys(w.audio),
  }));
}

const newId = () => `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;

function result(id: string, createdAt: string, plan: DeckPlan, r: Rendered, typeLabel: string): DeckResult {
  const dir = path.join(decksDir(), id);
  const url = (f: string) => fileUrl(id, f);
  const media = { tiktok: r.tiktok.map(url), instagram: r.instagram.map(url), sheet: url(r.sheet), ...(r.video ? { video: url(r.video) } : {}) };
  return {
    id, type: typeLabel, createdAt, target: plan.target, home: plan.home, audience: plan.audience,
    lesson: plan.lesson, list: plan.list, words: plan.wordIds, slides: plan.slides.length,
    media,
    files: {
      dir,
      tiktok: r.tiktok.map((f) => path.join(dir, f)),
      instagram: r.instagram.map((f) => path.join(dir, f)),
      sheet: path.join(dir, r.sheet),
      ...(r.video ? { video: path.join(dir, r.video) } : {}),
    },
    caption: plan.caption, tiktokTitle: plan.tiktokTitle, altText: plan.alt,
    hook: plan.hook, written: plan.written, notes: plan.notes,
  };
}

function store(id: string, createdAt: string, type: string, spec: unknown, plan: DeckPlan, res: DeckResult) {
  fs.writeFileSync(path.join(decksDir(), id, "deck.json"), JSON.stringify({ spec, result: res }, null, 2));
  saveDeck({ id, type, target: plan.target, home: plan.home, audience: plan.audience,
    spec: { ...(spec as object), lesson: plan.lesson, list: plan.list }, result: res, createdAt });
}

/** A hook the caller wrote must not be a near-repeat of one followers already saw. */
function guardHook(plan: DeckPlan, used: UsedHook[], reuse?: boolean) {
  if (!plan.written.hook || reuse) return;
  const near = closest(plan.hook, used);
  if (near && near.score >= REPEAT_AT) {
    throw new SpecError(
      `The hook "${plan.hook}" is too close to one already posted on ${near.hook.at.slice(0, 10)} (deck ${near.hook.deckId}): ` +
      `"${near.hook.text}". Write a different one (another person, moment or angle), or pass reuseHook: true to use it anyway.`,
    );
  }
}

export async function createDeck(input: unknown): Promise<DeckResult> {
  const spec = DeckSpec.parse(input);
  const used = usedHooks(spec.audience ?? spec.home);
  const plan = buildDeck(spec, used);
  guardHook(plan, used, spec.reuseHook);
  const id = newId();
  const createdAt = new Date().toISOString();
  const dir = path.join(decksDir(), id);
  const sizes = spec.sizes?.length ? spec.sizes : (["tiktok", "instagram"] as const);
  const r = await renderDeck(plan, [...sizes], dir, `${spec.type} · ${spec.target} from ${spec.home} · ${id}`);
  const res = result(id, createdAt, plan, r, spec.type);
  store(id, createdAt, spec.type, spec, plan, res);
  return res;
}

export async function createReel(input: unknown): Promise<DeckResult> {
  const spec = ReelSpec.parse(input);
  const used = usedHooks(spec.audience ?? spec.home);
  const plan = buildReelDeck({ ...spec, type: "reference", count: Math.min(spec.words?.length ?? 6, 8) }, used);
  guardHook(plan, used, spec.reuseHook);
  const words = new Map(getWords().map((w) => [w.id, w]));
  const audio = plan.wordIds.map((id) => audioFile(words.get(id)?.audio[spec.target]));
  if (audio.some((a) => !a)) throw new Error("A word in this reel has no recording in the app's content.");
  const id = newId();
  const createdAt = new Date().toISOString();
  const dir = path.join(decksDir(), id);
  const r = await renderListenReel(plan, audio as string[], dir, `reel · ${spec.target} from ${spec.home} · ${id}`);
  const res = result(id, createdAt, plan, r, "reel");
  store(id, createdAt, "reel", spec, plan, res);
  return res;
}

export function getDeck(id: string): DeckResult | null {
  return dbGetDeck<DeckResult>(id)?.result ?? null;
}

export function listDecks(limit = 20, type?: string) {
  return dbListDecks<DeckResult>(Math.min(limit, 100), type).map((d) => ({
    id: d.id, type: d.type, createdAt: d.createdAt, target: d.target, home: d.home, audience: d.audience,
    hook: d.result.hook ?? d.result.tiktokTitle, written: d.result.written ?? { hook: false, script: false },
    sheet: d.result.media.sheet,
    posted: Object.fromEntries(postsFor(d.id).map((p) => [p.platform, p.status])),
  }));
}
