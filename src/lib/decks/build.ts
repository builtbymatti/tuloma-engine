import { getThemes, getWords, lessonUse } from "../db";
import { LANG_NAMES, dirOf } from "../lang";
import type { OtterPose } from "../brand";
import type { Lang, Theme, Word } from "../types";
import { COPY, type HookVariant } from "./copy";
import { APP_NAME, freshest, type UsedHook } from "./hooks";
import { LISTS, STORY_WORDS } from "./lists";
import type { DeckSpec } from "./schema";

/* The slide plan the renderer draws. Text is final; images are content paths or otter poses. */

export interface Said { text: string; lang: Lang; dir: "ltr" | "rtl" }
export interface WordItem { id: string; image: string; target: Said; home: Said; hint?: string; gloss?: Said }
export type Art = { kind: "cards"; images: string[] } | { kind: "card"; image: string } | { kind: "otter"; pose: OtterPose };

export type SlidePlan =
  | { kind: "hook"; title: string; sub?: string; dir: "ltr" | "rtl"; lang: Lang; art: Art }
  | { kind: "word"; items: WordItem[]; step: number; steps: number }
  | { kind: "text"; title: string; sub?: string; dir: "ltr" | "rtl"; lang: Lang; chips: Record<string, Said>; art?: Art }
  | { kind: "save"; title: string; sub: string; dir: "ltr" | "rtl"; lang: Lang };

export interface DeckPlan {
  type: DeckSpec["type"];
  target: Lang;
  home: Lang;
  audience: Lang;
  lesson?: string;
  list?: string;
  wordIds: string[];
  slides: SlidePlan[];
  caption: { instagram: string; tiktok: string };
  tiktokTitle: string;
  alt: string;
  /** Slide 1's headline, as followers read it. */
  hook: string;
  /** Which parts the caller wrote; the rest came from the engine's templates. */
  written: { hook: boolean; script: boolean };
  /** Things the caller should know, e.g. a template hook that was already posted. */
  notes: string[];
}

export class SpecError extends Error {}

interface Bank { words: Word[]; byId: Map<string, Word>; themes: Theme[] }

function bank(): Bank {
  const words = getWords();
  if (!words.length) throw new SpecError("The app's content isn't synced yet. Run the sync (it happens on start) and try again.");
  return { words, byId: new Map(words.map((w) => [w.id, w])), themes: getThemes() };
}

const said = (w: Word, l: Lang): Said => ({ text: w.words[l], lang: l, dir: dirOf(l) });

function item(w: Word, spec: DeckSpec, audience: Lang): WordItem {
  const hint = spec.hints?.[w.id] ?? (spec.target === "zh" ? w.pinyin : undefined);
  // When the reader's language differs from the home language, add their word too.
  const gloss = audience !== spec.home && audience !== spec.target ? said(w, audience) : undefined;
  return { id: w.id, image: w.image, target: said(w, spec.target), home: said(w, spec.home), hint, gloss };
}

function resolveGroups(b: Bank, ids: string[]): Word[][] {
  return ids.map((group) => group.split("+").map((id) => {
    const w = b.byId.get(id.trim());
    if (!w) throw new SpecError(`Unknown word "${id}". Use find_words to look up the app's concept ids.`);
    return w;
  }));
}

/** Some concepts share a word in a language (zh 晚安 is both "good night" and "sleep well"): keep the first. */
function distinct(groups: Word[][], target: Lang): Word[][] {
  const seen = new Set<string>();
  const key = (w: Word) => (w.words[target] ?? "").toLowerCase().replace(/[\s!！?？.。,，、¡¿]/g, "");
  return groups.filter((g) => {
    const keys = g.map(key);
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  });
}

/** Picks the words: explicit ids, a lesson, a curated list, or the least used early lesson for this pair. */
function pickWords(b: Bank, spec: DeckSpec, fallbackList?: string): { groups: Word[][]; lesson?: string; list?: string } {
  if (spec.words?.length) return { groups: resolveGroups(b, spec.words) };
  const picked = pickAutomatic(b, spec, fallbackList);
  return { ...picked, groups: distinct(picked.groups, spec.target) };
}

function pickAutomatic(b: Bank, spec: DeckSpec, fallbackList?: string): { groups: Word[][]; lesson?: string; list?: string } {
  if (spec.lesson) {
    const ws = b.words.filter((w) => w.theme === spec.lesson).sort((a, x) => a.sort - x.sort);
    if (!ws.length) throw new SpecError(`Unknown lesson "${spec.lesson}". Call overview for the lesson list.`);
    return { groups: ws.map((w) => [w]), lesson: spec.lesson };
  }
  const list = spec.list ?? fallbackList;
  if (list) return { groups: resolveGroups(b, LISTS[list].ids), list };
  // Rotate through the first 25 lessons (concrete, illustratable words), least used for this pair first.
  const uses = lessonUse(spec.target, spec.home);
  const early = b.themes.filter((t) => t.sort <= 25).sort((a, x) => (uses.get(a.id) ?? 0) - (uses.get(x.id) ?? 0) || a.sort - x.sort);
  const lesson = early[0].id;
  return { groups: b.words.filter((w) => w.theme === lesson).sort((a, x) => a.sort - x.sort).map((w) => [w]), lesson };
}

/** Template hook variants that read well for a word set, the list's own first. */
function variantsFor(list: string | undefined): HookVariant[] {
  const own: HookVariant = list ? LISTS[list].hook : "topic";
  const extra: HookVariant[] = list === "first_words" ? ["first"] : list === "day_one" ? ["before_school"] : [];
  return [...new Set<HookVariant>([own, ...extra, "butcher", "topic"])];
}

function templateHook(spec: DeckSpec, audience: Lang, n: number, variant: HookVariant, topic: string): string {
  const copy = COPY[audience];
  return copy.hooks[variant]({ n, t: spec.target, h: spec.home, age: spec.age ?? 5, school: spec.school ?? copy.defaultSchool, topic });
}

const REPEAT_NOTE = "This template hook was already posted. Write your own hook (see the writing brief in overview) so followers don't see it twice.";

/** Checks text the caller wrote against the rules every slide follows. */
function checkWritten(label: string, text: string | undefined, opts: { noApp?: boolean } = {}) {
  if (!text) return;
  if (/#|https?:\/\/|www\./i.test(text)) throw new SpecError(`${label}: no hashtags or links on slides; the caption carries those.`);
  if (opts.noApp && text.match(APP_NAME)) throw new SpecError(`${label}: don't name the app here. Slide 1 is about a person; the app comes later, once.`);
}

/** A story or manifesto script written by the caller: the rules the templates follow, enforced. */
function checkScript(spec: DeckSpec) {
  const slides = spec.slides!;
  const [min, max] = spec.type === "story" ? [4, 8] : [3, 8];
  if (slides.length < min || slides.length > max) throw new SpecError(`A ${spec.type} script needs ${min} to ${max} slides (got ${slides.length}).`);
  slides.forEach((s, i) => {
    checkWritten(`slides[${i}].text`, s.text, { noApp: spec.type === "story" && i === 0 });
    checkWritten(`slides[${i}].sub`, s.sub, { noApp: spec.type === "story" && i === 0 });
    if (/\{w\}/.test(s.text) && !s.word) throw new SpecError(`slides[${i}] uses {w} but has no word. Set word to a concept id from find_words.`);
  });
  const named = slides.reduce((n, s) => n + (`${s.text} ${s.sub ?? ""}`.match(APP_NAME)?.length ?? 0), 0);
  if (named > 1) throw new SpecError(`The app is named ${named} times. Name it once, after slide 1.`);
  if (spec.type === "story" && !slides.some((s) => s.word)) {
    throw new SpecError("A story shows at least one word from the app: give one or more slides a word (concept id) and say it with {w}.");
  }
}

function topicName(b: Bank, audience: Lang, lesson?: string, list?: string): string {
  if (list) return LISTS[list].topic[audience];
  const theme = b.themes.find((t) => t.id === lesson);
  return theme ? theme.names[audience] : "";
}

function fill(template: string, spec: DeckSpec, audience: Lang): string {
  return template.replaceAll("{age}", String(spec.age ?? 5)).replaceAll("{T}", LANG_NAMES[audience][spec.target]).replaceAll("{t}", LANG_NAMES[audience][spec.target]);
}

function captionFor(spec: DeckSpec, audience: Lang, title: string, body: string[], wordCount: number) {
  if (spec.caption) return { instagram: spec.caption, tiktok: spec.caption };
  const copy = COPY[audience].caption;
  const tags = (spec.hashtags ?? copy.hashtags).map((t) => (t.startsWith("#") ? t : `#${t}`));
  const instagram = [title, ...body, copy.install(wordCount), copy.keywords(spec.target), tags.join(" ")].filter(Boolean).join("\n\n");
  // TikTok captions are read in a strip; keep the hook, the install line and a few tags.
  const tiktok = [title, copy.install(wordCount), tags.slice(0, 4).join(" ")].join("\n\n");
  return { instagram, tiktok };
}

const line = (it: WordItem) => `${it.target.text}${it.hint ? ` (${it.hint})` : ""} = ${it.home.text}`;

export function buildDeck(spec: DeckSpec, used: UsedHook[] = []): DeckPlan {
  const b = bank();
  const audience = spec.audience ?? spec.home;
  if (spec.target === spec.home) throw new SpecError("target and home must be different languages.");
  checkWritten("hook", spec.hook, { noApp: true });
  checkWritten("sub", spec.sub);
  if (spec.slides) {
    if (spec.type !== "story" && spec.type !== "manifesto") throw new SpecError("slides is for story and manifesto decks only.");
    checkScript(spec);
  }
  const notes: string[] = [];
  const isRepeat = (text: string) => freshest([text], used).repeat;
  const copy = COPY[audience];
  const totalWords = b.words.length;
  const saveTitle = spec.save?.title ?? copy.saveTitle;
  const saveSub = spec.save?.sub ?? copy.saveSub(totalWords);
  const save: SlidePlan = { kind: "save", title: saveTitle, sub: saveSub, dir: dirOf(audience), lang: audience };
  const base = { type: spec.type, target: spec.target, home: spec.home, audience };

  if (spec.type === "reference" || spec.type === "callout") {
    const picked = pickWords(b, spec, spec.type === "callout" ? "day_one" : undefined);
    let groups = picked.groups;
    if (spec.type === "reference") groups = groups.slice(0, spec.count ?? 6);
    // Callouts show two words per slide so ten day-one words fit in five swipes.
    if (spec.type === "callout") {
      const flat = groups.flat().slice(0, 10);
      groups = [];
      for (let i = 0; i < flat.length; i += 2) groups.push(flat.slice(i, i + 2));
    }
    const items = groups.map((g) => g.map((w) => item(w, spec, audience)));
    const n = items.flat().length;
    const topic = topicName(b, audience, picked.lesson, picked.list);
    const school = spec.school ?? copy.defaultSchool;
    let title: string;
    if (spec.hook) title = spec.hook;
    else if (spec.type === "callout") {
      title = copy.callout({ n, t: spec.target, h: spec.home, age: spec.age ?? 5, school, topic, city: spec.city });
      if (isRepeat(title)) notes.push(REPEAT_NOTE);
    } else if (spec.hookVariant) {
      title = templateHook(spec, audience, n, spec.hookVariant, topic);
      if (isRepeat(title)) notes.push(REPEAT_NOTE);
    } else {
      // Rotate the template variants so the fallback doesn't repeat the last post's hook.
      const pick = freshest(variantsFor(picked.list).map((v) => templateHook(spec, audience, n, v, topic)), used);
      title = pick.text;
      if (pick.repeat) notes.push(REPEAT_NOTE);
    }
    const sub = spec.sub ?? (spec.type === "callout"
      ? copy.calloutSub({ n, t: spec.target, h: spec.home, age: spec.age ?? 5, school, topic })
      : copy.forKids(spec.home));
    const slides: SlidePlan[] = [
      { kind: "hook", title, sub, dir: dirOf(audience), lang: audience, art: { kind: "cards", images: items.flat().slice(0, 3).map((i) => i.image) } },
      ...items.map((its, i): SlidePlan => ({ kind: "word", items: its, step: i + 1, steps: items.length })),
      save,
    ];
    const lines = items.flat().map(line).join("\n");
    return {
      ...base, lesson: picked.lesson, list: picked.list, wordIds: items.flat().map((i) => i.id), slides,
      caption: captionFor(spec, audience, title, [lines, COPY[audience].caption.save], totalWords),
      tiktokTitle: title.slice(0, 90),
      alt: `Illustrated word cards from the Tuloma app: ${items.flat().map((i) => `${i.target.text} (${i.home.text})`).join(", ")}.`,
      hook: title, written: { hook: !!spec.hook, script: false }, notes,
    };
  }

  if (spec.type === "manifesto") {
    const m = copy.manifesto;
    const custom = spec.slides;
    const body: SlidePlan[] = custom
      ? custom.map((s) => textSlide(b, spec, audience, s.text, s.sub, s.word, s.otter))
      : [
          ...m.items.map(([t, s]): SlidePlan => ({ kind: "text", title: t, sub: s, dir: dirOf(audience), lang: audience, chips: {} })),
          { kind: "text", title: m.closer[0], sub: m.closer[1], dir: dirOf(audience), lang: audience, chips: {}, art: { kind: "otter", pose: "welcome" } },
        ];
    const title = spec.hook ?? m.title;
    const slides: SlidePlan[] = [
      { kind: "hook", title, sub: spec.sub ?? m.sub, dir: dirOf(audience), lang: audience, art: { kind: "otter", pose: "thoughtful" } },
      ...body,
    ];
    const bodyText = custom ? custom.map((s) => s.text).join("\n") : m.items.map(([t]) => t).join("\n");
    if (!spec.hook && isRepeat(title)) notes.push("The default manifesto was already posted. Write a new one: pass hook and slides.");
    const wordIds = custom ? custom.flatMap((s) => (s.word ? [s.word] : [])) : [];
    return {
      ...base, wordIds, slides, caption: captionFor(spec, audience, title, [bodyText], totalWords), tiktokTitle: title.slice(0, 90), alt: `${title} ${bodyText}`,
      hook: title, written: { hook: !!spec.hook, script: !!custom }, notes,
    };
  }

  // Story: second person, so the reader pictures their own child. The app appears on slide 2, the punchline is last.
  const story = copy.story.lines;
  const ids = STORY_WORDS;
  const chipsAll: Record<string, Said> = {};
  for (const [k, id] of Object.entries(ids)) chipsAll[k] = said(b.byId.get(id)!, spec.target);
  const arts: (Art | undefined)[] = [
    { kind: "card", image: b.byId.get("fam_grandma")!.image },
    { kind: "otter", pose: "welcome" },
    { kind: "card", image: b.byId.get(ids.w1)!.image },
    { kind: "card", image: b.byId.get(ids.w2)!.image },
    { kind: "card", image: b.byId.get(ids.w3)!.image },
    { kind: "otter", pose: "thoughtful" },
    { kind: "otter", pose: "goodbye" },
  ];
  // A written slide with neither a word nor a pose still gets the otter, like every slide of the default story.
  const pose = (i: number, n: number): OtterPose => (i === 0 ? "thoughtful" : i === n - 1 ? "goodbye" : i === 1 ? "welcome" : "thoughtful");
  const slides: SlidePlan[] = spec.slides
    ? spec.slides.map((s, i, all) => textSlide(b, spec, audience, s.text, s.sub, s.word, s.otter ?? (s.word ? undefined : pose(i, all.length))))
    : story.map(([t, s], i): SlidePlan => ({ kind: "text", title: fill(t, spec, audience), sub: s || undefined, dir: dirOf(audience), lang: audience, chips: chipsAll, art: arts[i] }));
  if (spec.hook && slides[0].kind === "text") slides[0] = { ...slides[0], title: spec.hook };
  const first = slides[0].kind === "text" ? slides[0].title : "";
  const plain = (s: SlidePlan) => (s.kind === "text" ? s.title.replace(/\{(w\d?)\}([.。])?/g, (_, k, mark = "") => {
    const text = s.chips[k]?.text ?? chipsAll[k]?.text ?? "";
    return /[.!?…。！？]$/.test(text) ? text : text + mark; // same rule as the slides: no "Hej!."
  }) : "");
  const storyText = slides.map(plain).join("\n");
  const hook = plain(slides[0]) || first;
  const wrote = !!spec.slides || !!spec.hook;
  if (!wrote && isRepeat(hook)) notes.push("The default story was already posted. Write a new one: pass slides (see the writing brief in overview).");
  return {
    ...base, wordIds: spec.slides ? spec.slides.flatMap((s) => (s.word ? [s.word] : [])) : Object.values(ids), slides,
    caption: captionFor(spec, audience, hook, [storyText.split("\n").slice(1).join("\n")], totalWords),
    tiktokTitle: hook.slice(0, 90),
    alt: storyText,
    hook, written: { hook: wrote, script: !!spec.slides }, notes,
  };
}

function textSlide(b: Bank, spec: DeckSpec, audience: Lang, text: string, sub?: string, wordId?: string, pose?: OtterPose): SlidePlan {
  const w = wordId ? b.byId.get(wordId) : undefined;
  if (wordId && !w) throw new SpecError(`Unknown word "${wordId}".`);
  const chips: Record<string, Said> = w ? { w: said(w, spec.target) } : {};
  const art: Art | undefined = w ? { kind: "card", image: w.image } : pose ? { kind: "otter", pose } : undefined;
  return { kind: "text", title: fill(text, spec, audience), sub, dir: dirOf(audience), lang: audience, chips, art };
}

/** Reel plan: single-word slides only, every word must have the app's recording in the target language. */
export function buildReelDeck(spec: DeckSpec, used: UsedHook[] = []): DeckPlan {
  const built = buildDeck({ ...spec, type: "reference", words: spec.words?.flatMap((w) => w.split("+")) }, used);
  // A reel says one word per slide, so two-word slides from a curated list are split.
  const singles: SlidePlan[] = built.slides.flatMap((s): SlidePlan[] => (s.kind === "word" ? s.items.map((it) => ({ ...s, items: [it] })) : [s]));
  const steps = singles.filter((s) => s.kind === "word").length;
  let step = 0;
  const plan: DeckPlan = { ...built, slides: singles.map((s) => (s.kind === "word" ? { ...s, step: ++step, steps } : s)) };
  const b = bank();
  const missing = plan.wordIds.filter((id) => !b.byId.get(id)?.audio[spec.target]);
  if (missing.length) throw new SpecError(`No recording in ${spec.target} for: ${missing.join(", ")}.`);
  return plan;
}
