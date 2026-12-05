import { postedDeckResults } from "../db";
import type { Lang } from "../types";

/**
 * Hooks already posted, and how close a new one is to them. Followers see
 * every post on the account, so a hook that only swaps the number or the
 * language name ("6 German words a 5-year-old will butcher" after "8 Spanish
 * words a 5-year-old will butcher") counts as a repeat.
 */

/** At or above this a hook counts as a repeat. */
export const REPEAT_AT = 0.75;

export const APP_NAME = /tuloma|تولوما/gi;

export interface UsedHook { text: string; deckId: string; type: string; at: string }

/** Letters only: drops numbers, punctuation, spaces and word placeholders, so it works for every script. */
function letters(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/\{[a-z]*\d?\}/g, "").replace(/[\p{P}\p{S}\p{N}\s]+/gu, "");
}

function bigrams(s: string): Map<string, number> {
  const m = new Map<string, number>();
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2);
    m.set(g, (m.get(g) ?? 0) + 1);
  }
  return m;
}

/** Dice coefficient on letter pairs: 1 for the same letters, 0 for nothing in common. */
export function similarity(a: string, b: string): number {
  const x = letters(a), y = letters(b);
  if (x.length < 2 || y.length < 2) return x === y ? 1 : 0;
  const bx = bigrams(x), by = bigrams(y);
  let shared = 0;
  for (const [g, n] of bx) shared += Math.min(n, by.get(g) ?? 0);
  return (2 * shared) / (x.length - 1 + (y.length - 1));
}

/** Hooks of decks that went out (or are scheduled) in this audience language, newest first. */
export function usedHooks(audience: Lang): UsedHook[] {
  return postedDeckResults<{ hook?: string; tiktokTitle?: string }>(audience).map((d) => ({
    text: d.result.hook ?? d.result.tiktokTitle ?? "",
    deckId: d.id,
    type: d.type,
    at: d.createdAt,
  })).filter((h) => h.text);
}

export function closest(text: string, used: UsedHook[]): { hook: UsedHook; score: number } | null {
  let best: { hook: UsedHook; score: number } | null = null;
  for (const hook of used) {
    const score = similarity(text, hook.text);
    if (!best || score > best.score) best = { hook, score };
  }
  return best;
}

/** The first candidate that isn't a repeat, or the least repeated one. */
export function freshest(candidates: string[], used: UsedHook[]): { text: string; repeat: boolean } {
  const scored = candidates.map((text, i) => ({ text, i, score: closest(text, used)?.score ?? 0 }));
  const fresh = scored.find((c) => c.score < REPEAT_AT);
  if (fresh) return { text: fresh.text, repeat: false };
  const least = scored.sort((a, b) => a.score - b.score || a.i - b.i)[0];
  return { text: least.text, repeat: true };
}
