import { PALETTE, brandDataUri, hasBrandFile, otter } from "../brand";
import type { Art, Said, SlidePlan, WordItem } from "../decks/build";

/**
 * Slide templates in the app's own look: its paper tone, white word cards,
 * Quicksand for words (as in the app), Sentient for headlines (as on the
 * website), the terracotta progress dots from a lesson. Text sits in the top
 * third and clear of each platform's own buttons.
 */

export type Size = "tiktok" | "instagram";

export const SIZES: Record<Size, { w: number; h: number; pad: { t: number; r: number; b: number; l: number } }> = {
  // TikTok draws its tabs at the top, its buttons on the right and the caption at the bottom.
  tiktok: { w: 1080, h: 1920, pad: { t: 220, r: 150, b: 430, l: 84 } },
  instagram: { w: 1080, h: 1350, pad: { t: 104, r: 92, b: 92, l: 92 } },
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const attrs = (s: Said) => `lang="${s.lang}" dir="${s.dir}"`;

function cardImg(src: string, cls = "") {
  return `<div class="card ${cls}"><img src="${esc(src)}" alt=""></div>`;
}

function art(a: Art | undefined, resolve: (p: string) => string): string {
  if (!a) return "";
  if (a.kind === "otter") return `<div class="art"><img class="otter" src="${otter(a.pose)}" alt=""></div>`;
  if (a.kind === "card") return `<div class="art">${cardImg(resolve(a.image), "mid")}</div>`;
  const tilt = ["-6deg", "3deg", "-2deg"];
  return `<div class="art"><div class="fan">${a.images.map((src, i) =>
    `<div class="card fanned" style="transform:rotate(${tilt[i]});z-index:${3 - i}"><img src="${esc(resolve(src))}" alt=""></div>`).join("")}</div></div>`;
}

/** Story text with {w1}-style slots turned into the word itself, set in the app's word font. */
function withChips(text: string, chips: Record<string, Said>): string {
  return esc(text).replace(/\{(w\d?)\}([.。])?/g, (_, k, mark = "") => {
    const c = chips[k];
    if (!c) return "";
    // The app writes some words with their own punctuation ("Hej!"); don't add a second mark after them.
    const tail = /[.!?…。！？]$/.test(c.text) ? "" : mark;
    return `<span class="w" ${attrs(c)}>${esc(c.text)}</span>${tail}`;
  });
}

function wordBlock(it: WordItem, resolve: (p: string) => string, pair: boolean, group: string) {
  // Every block has the same five rows, empty or not, so two words side by side line up row for row.
  return `<div class="word ${pair ? "half" : ""}">
    <div class="target" ${attrs(it.target)} data-fit="2" data-group="${group}">${esc(it.target.text)}</div>
    <div class="hint">${it.hint ? esc(it.hint) : ""}</div>
    <div class="home" ${attrs(it.home)}>${esc(it.home.text)}</div>
    <div class="gloss" ${it.gloss ? attrs(it.gloss) : ""}>${it.gloss ? esc(it.gloss.text) : ""}</div>
    ${cardImg(resolve(it.image), pair ? "small" : "big")}
  </div>`;
}

const dots = (step: number, steps: number) =>
  `<div class="dots" aria-hidden="true">${Array.from({ length: steps }, (_, i) => `<i class="${i < step ? "on" : ""}"></i>`).join("")}</div>`;

const foot = () =>
  `<footer><img src="${brandDataUri("otter-standing.svg")}" alt=""><span>tuloma</span></footer>`;

function slideHtml(s: SlidePlan, resolve: (p: string) => string): string {
  switch (s.kind) {
    case "hook":
      return `<section class="slide hook">
        <div class="text" lang="${s.lang}" dir="${s.dir}"><h1 data-fit="4">${esc(s.title)}</h1>${s.sub ? `<p class="sub">${esc(s.sub)}</p>` : ""}</div>
        ${art(s.art, resolve)}${foot()}</section>`;
    case "word":
      return `<section class="slide words">
        <div class="row ${s.items.length > 1 ? "pair" : ""}">${s.items.map((it) => wordBlock(it, resolve, s.items.length > 1, `w${s.step}`)).join("")}</div>
        ${dots(s.step, s.steps)}${foot()}</section>`;
    case "text":
      return `<section class="slide textual ${s.art ? "" : "statement"}">
        <div class="text" lang="${s.lang}" dir="${s.dir}"><h2 data-fit="6">${withChips(s.title, s.chips)}</h2>${s.sub ? `<p class="sub">${esc(s.sub)}</p>` : ""}</div>
        ${art(s.art, resolve)}${foot()}</section>`;
    case "save":
      return `<section class="slide save">
        <div class="text" lang="${s.lang}" dir="${s.dir}"><h1 data-fit="2">${esc(s.title)}</h1><p class="sub">${esc(s.sub)}</p></div>
        <div class="art"><img class="otter" src="${otter("welcome")}" alt=""></div>${foot()}</section>`;
  }
}

export function deckHtml(slides: SlidePlan[], size: Size, resolve: (p: string) => string): string {
  const { w, h, pad } = SIZES[size];
  const tt = size === "tiktok";
  const P = PALETTE;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  ${hasBrandFile("sentient.woff2") ? `@font-face { font-family: "Sentient"; src: url("${brandDataUri("sentient.woff2")}") format("woff2"); font-weight: 200 700; }` : ""}
  @font-face { font-family: "Quicksand"; src: url("${brandDataUri("quicksand.woff2")}") format("woff2"); font-weight: 300 700; }
  :root {
    --paper: ${P.paper}; --card: ${P.card}; --ink: ${P.ink}; --muted: ${P.muted}; --accent: ${P.accent}; --off: ${P.dotOff};
    --display: "Sentient", "Noto Naskh Arabic", "Geeza Pro", "Noto Serif CJK SC", "Songti SC", Georgia, serif;
    --round: "Quicksand", "Noto Sans Arabic", "Geeza Pro", "Noto Sans CJK SC", "PingFang SC", system-ui, sans-serif;
    --h1: ${tt ? 96 : 82}px; --h2: ${tt ? 84 : 70}px; --sub: ${tt ? 40 : 36}px;
    --word: ${tt ? 150 : 124}px; --word-half: ${tt ? 92 : 78}px; --home: ${tt ? 54 : 46}px;
    --big: ${tt ? 560 : 430}px; --small: ${tt ? 380 : 330}px; --mid: ${tt ? 470 : 370}px; --fan: ${tt ? 300 : 250}px; --otter: ${tt ? 540 : 400}px;
  }
  * { box-sizing: border-box; margin: 0; }
  body { background: var(--paper); }
  .slide {
    width: ${w}px; height: ${h}px; overflow: hidden; position: relative;
    padding: ${pad.t}px ${pad.r}px ${pad.b}px ${pad.l}px;
    display: flex; flex-direction: column; background: var(--paper); color: var(--ink);
    font-family: var(--display);
  }
  /* The top third carries the message; it is what a sound-off scroller reads. */
  .text { flex: none; text-align: start; }
  h1 { font-size: var(--h1); font-weight: 400; line-height: 1.07; letter-spacing: -0.02em; text-wrap: balance; }
  h2 { font-size: var(--h2); font-weight: 400; line-height: 1.12; letter-spacing: -0.015em; text-wrap: pretty; }
  .sub { margin-top: ${tt ? 30 : 24}px; font-family: var(--round); font-weight: 600; font-size: var(--sub); line-height: 1.3; color: var(--muted); }
  .w { font-family: var(--round); font-weight: 700; letter-spacing: 0; }
  .art { flex: 1; min-height: 0; display: grid; place-items: center; }
  .card {
    flex: none; display: grid; place-items: center; background: var(--card); border-radius: 18%;
    /* Lit from above: a thin lip of shadow under the card, nothing around it. */
    box-shadow: 0 5px 0 rgba(63, 55, 47, 0.06), inset 0 0 0 2px rgba(63, 55, 47, 0.04);
  }
  .card img { width: 74%; height: 74%; object-fit: contain; }
  .card.big { width: var(--big); height: var(--big); }
  .card.mid { width: var(--mid); height: var(--mid); }
  .card.small { width: var(--small); height: var(--small); }
  .fan { display: flex; }
  .card.fanned { width: var(--fan); height: var(--fan); }
  .card.fanned + .card.fanned { margin-inline-start: -40px; }
  .otter { width: var(--otter); height: var(--otter); object-fit: contain; }
  .words .row { flex: 1; display: flex; align-items: center; justify-content: center; }
  .word { display: flex; flex-direction: column; align-items: center; text-align: center; width: 100%; }
  .word > :empty { display: none; }
  /* Two words side by side share one grid: each row (word, hint, home, gloss, card) lines up across both. */
  .words .row.pair { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: repeat(5, auto); column-gap: ${tt ? 36 : 40}px; align-content: center; }
  .word.half { display: grid; grid-row: span 5; grid-template-rows: subgrid; justify-items: center; align-items: end; min-width: 0; }
  .word.half > :empty { display: block; margin: 0; }
  .word.half .card { align-self: start; }
  .target { font-family: var(--round); font-weight: 600; font-size: var(--word); line-height: 1.1; letter-spacing: -0.01em; max-width: 100%; text-wrap: balance; overflow-wrap: normal; }
  .half .target { font-size: var(--word-half); }
  /* Arabic letters rise and fall further than Latin ones; give their lines room so nothing collides. */
  .target:lang(ar), h1:lang(ar), h2:lang(ar) { line-height: 1.45; }
  .home:lang(ar), .gloss:lang(ar), .sub:lang(ar) { line-height: 1.5; }
  .hint { margin-top: 10px; font-family: var(--display); font-style: italic; font-size: ${tt ? 52 : 44}px; color: var(--muted); }
  .half .hint { font-size: ${tt ? 40 : 34}px; }
  .home { margin-top: 12px; font-family: var(--round); font-weight: 500; font-size: var(--home); color: var(--muted); }
  .half .home { font-size: ${tt ? 40 : 34}px; }
  .gloss { margin-top: 4px; font-family: var(--display); font-style: italic; font-size: ${tt ? 40 : 34}px; color: var(--muted); }
  .word .card { margin-top: ${tt ? 56 : 40}px; }
  .dots { display: flex; justify-content: center; gap: 16px; margin-top: ${tt ? 36 : 24}px; }
  .dots i { width: 16px; height: 16px; border-radius: 50%; background: var(--off); }
  .dots i.on { background: var(--accent); }
  /* A statement slide is a poster: the line sits in the middle of the frame, the brand at the foot. */
  .statement .text { flex: 1; display: flex; flex-direction: column; justify-content: center; }
  .statement h2 { font-size: ${tt ? 124 : 104}px; line-height: 1.04; letter-spacing: -0.025em; text-wrap: balance; }
  .statement .sub { font-size: ${tt ? 46 : 40}px; max-width: 24ch; }
  footer { flex: none; display: flex; align-items: center; gap: 12px; margin-top: auto; padding-top: ${tt ? 28 : 24}px; font-family: var(--round); font-weight: 600; font-size: 34px; color: var(--ink); }
  footer img { height: 54px; width: auto; }
  .save .text h1 { font-size: ${tt ? 128 : 108}px; }
  </style></head><body>${slides.map((s) => slideHtml(s, resolve)).join("")}
  <script>
  // Shrink any text that would wrap past its line budget or overflow its box. Runs after fonts load.
  window.__fit = () => {
    for (const el of document.querySelectorAll("[data-fit]")) {
      const max = Number(el.dataset.fit);
      let size = parseFloat(getComputedStyle(el).fontSize);
      const lines = () => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
      while (size > 34 && (lines() > max || el.scrollWidth > el.clientWidth + 1)) { size -= 2; el.style.fontSize = size + "px"; }
    }
    const groups = {};
    for (const el of document.querySelectorAll("[data-group]")) (groups[el.dataset.group] ||= []).push(el);
    for (const els of Object.values(groups)) {
      const min = Math.min(...els.map((el) => parseFloat(getComputedStyle(el).fontSize)));
      for (const el of els) el.style.fontSize = min + "px";
    }
  };
  </script></body></html>`;
}

/** One image with every slide in a row-wrapped grid, for a quick look in Discord. */
export function sheetHtml(images: string[], title: string): string {
  const P = PALETTE;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face { font-family: "Quicksand"; src: url("${brandDataUri("quicksand.woff2")}") format("woff2"); font-weight: 300 700; }
  * { box-sizing: border-box; margin: 0; }
  body { background: ${P.paper}; color: ${P.ink}; font-family: "Quicksand", system-ui, sans-serif; width: 1240px; padding: 40px; }
  p { font-weight: 600; font-size: 26px; margin-bottom: 28px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 24px; }
  figure { display: grid; gap: 10px; }
  img { width: 100%; aspect-ratio: 9 / 16; object-fit: cover; border-radius: 14px; box-shadow: 0 3px 0 rgba(63,55,47,.06); }
  figcaption { font-size: 20px; font-weight: 600; color: ${P.muted}; font-variant-numeric: tabular-nums; }
  </style></head><body><p>${esc(title)}</p><div class="grid">${images.map((src, i) =>
    `<figure><img src="${src}" alt=""><figcaption>${i + 1}</figcaption></figure>`).join("")}</div></body></html>`;
}
