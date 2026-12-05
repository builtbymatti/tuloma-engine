import { z } from "zod";
import { LANGS } from "../types";
import { LISTS } from "./lists";

const lang = z.enum(LANGS);

/**
 * What a caller (Hermes, a script, a person) sends to make a deck. Everything
 * but type, target and home is optional: the engine fills the rest from the
 * app's content and its own copy.
 */
export const DeckSpec = z.object({
  type: z.enum(["reference", "callout", "story", "manifesto"]).describe(
    "reference: one word per slide from the app, saveable (the conversion format, post this most). " +
    "callout: 'If you speak X and your kid starts preschool' + 10 day-one words (highest intent). " +
    "story: second-person family story, app on slide 2, punchline last (reach). " +
    "manifesto: what Tuloma refuses to add (shares and comments; use sparingly).",
  ),
  target: lang.describe("The language the child learns. One of en, es, fr, de, sv, ar, zh."),
  home: lang.describe("The language the family speaks at home (shown under each word)."),
  audience: lang.optional().describe("Language of the slide text and caption. Defaults to home."),
  list: z.enum(Object.keys(LISTS) as [string, ...string[]]).optional().describe(
    "A curated word set: " + Object.keys(LISTS).join(", ") + ". Ignored when words or lesson are given.",
  ),
  lesson: z.string().optional().describe("One of the app's lesson ids, e.g. lesson_02_animals. Uses its 8 words."),
  words: z.array(z.string()).max(12).optional().describe("Concept ids in order. 'fam_mother+fam_father' puts two on one slide."),
  count: z.number().int().min(4).max(8).optional().describe("Word slides for reference decks (default 6, max 8 so the deck fits an Instagram carousel)."),
  hook: z.string().max(140).optional().describe(
    "Slide 1's headline, written by you in the audience language. Write one for every deck: name a person and a moment, " +
    "under 90 characters, no app name, no hashtags. Refused when it is close to a hook already posted (see list_decks). " +
    "Without it the engine uses a template hook.",
  ),
  reuseHook: z.boolean().optional().describe("Allow a hook close to one already posted."),
  hookVariant: z.enum(["first", "butcher", "before_school", "topic"]).optional().describe("Pick a template hook instead of writing one."),
  sub: z.string().max(120).optional().describe("Replaces the line under the headline."),
  age: z.number().int().min(2).max(9).optional().describe("Child's age used in hooks (default 5)."),
  school: z.string().max(40).optional().describe("What the preschool is called for this family, e.g. 'Kita', 'förskolan'."),
  city: z.string().max(40).optional().describe("Optional city for callouts, e.g. Berlin."),
  hints: z.record(z.string(), z.string().max(40)).optional().describe(
    "Pronunciation hints per concept id, written for the audience, e.g. { ani_cat: 'KAHT-suh' }. Chinese gets pinyin automatically.",
  ),
  slides: z.array(z.object({
    text: z.string().max(220),
    sub: z.string().max(160).optional(),
    word: z.string().optional().describe("Concept id whose illustration sits under the text; {w} in text inserts the word itself."),
    otter: z.enum(["welcome", "thoughtful", "goodbye"]).optional(),
  })).max(8).optional().describe(
    "Story and manifesto only: your script, one entry per slide, in the audience language. Story: 4 to 8 slides, slide 1 names a person " +
    "and doesn't mention the app, the app is named once, at least one slide has a word from the app (said with {w}). " +
    "{T} inserts the target language's name, {age} the age. Without slides the engine's one default script is used.",
  ),
  save: z.object({ title: z.string().max(60), sub: z.string().max(140) }).partial().optional().describe("Replaces the closing save slide."),
  caption: z.string().max(2200).optional().describe("Replaces the generated caption entirely."),
  hashtags: z.array(z.string()).max(10).optional(),
  sizes: z.array(z.enum(["tiktok", "instagram"])).optional().describe("Default both: tiktok 1080×1920, instagram 1080×1350."),
});

export type DeckSpec = z.infer<typeof DeckSpec>;

export const ReelSpec = z.object({
  target: lang,
  home: lang,
  audience: lang.optional(),
  list: z.enum(Object.keys(LISTS) as [string, ...string[]]).optional(),
  lesson: z.string().optional(),
  words: z.array(z.string()).max(8).optional(),
  hook: z.string().max(140).optional().describe("Slide 1's headline, written by you. Same rules as create_deck."),
  reuseHook: z.boolean().optional(),
  age: z.number().int().min(2).max(9).optional(),
  hints: z.record(z.string(), z.string().max(40)).optional(),
});

export type ReelSpec = z.infer<typeof ReelSpec>;
