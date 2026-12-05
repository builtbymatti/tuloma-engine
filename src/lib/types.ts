export const LANGS = ["en", "es", "fr", "de", "sv", "ar", "zh"] as const;
export type Lang = (typeof LANGS)[number];

export type Translations = Record<Lang, string>;

/** One of the app's 65 lessons. */
export interface Theme {
  id: string;
  sort: number;
  names: Translations;
}

/** One of the app's 520 words, exactly as the app shows and says it. */
export interface Word {
  id: string;
  theme: string;
  sort: number;
  /** Path inside the shared content pack, e.g. illustrations/ani_cat.svg */
  image: string;
  words: Translations;
  /** Paths inside DATA_DIR/content to the app's recording of the word, per language. */
  audio: Partial<Record<Lang, string>>;
  pinyin: string;
}
