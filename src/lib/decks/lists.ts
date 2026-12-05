/**
 * Hand-picked word sets for situations parents search for. Ids are the app's
 * concept ids. "a+b" puts two words on one slide.
 */
export const LISTS: Record<string, { ids: string[]; hook: "first" | "before_school" | "topic"; topic: Record<string, string> }> = {
  first_words: {
    ids: ["fam_mother+fam_father", "ani_dog", "ani_cat", "fod_water", "wnt_more", "wnt_no"],
    hook: "first",
    topic: { en: "first words", sv: "första orden", de: "erste Wörter", es: "primeras palabras", fr: "premiers mots", ar: "الكلمات الأولى", zh: "最初的词" },
  },
  day_one: {
    ids: ["grt_hello", "grt_bye", "fel_need_to_pee", "fel_hungry", "fel_thirsty", "wnt_help", "fel_it_hurts", "tlk_dont_understand", "tlk_my_turn", "grt_thank_you"],
    hook: "before_school",
    topic: { en: "the first day", sv: "första dagen", de: "der erste Tag", es: "el primer día", fr: "le premier jour", ar: "اليوم الأول", zh: "第一天" },
  },
  bedtime: {
    ids: ["rtn_brush_teeth", "clo_pajamas", "rtn_go_to_bed", "rom_teddy", "grt_good_night", "snt_i_love_you"],
    hook: "topic",
    topic: { en: "bedtime", sv: "läggdags", de: "Schlafenszeit", es: "la hora de dormir", fr: "l'heure du coucher", ar: "وقت النوم", zh: "睡前" },
  },
  morning: {
    ids: ["rtn_wake_up", "rtn_get_dressed", "rtn_brush_teeth", "rtn_eat_breakfast", "rtn_go_outside", "grt_good_morning"],
    hook: "topic",
    topic: { en: "the morning rush", sv: "morgonstressen", de: "der Morgen", es: "las mañanas", fr: "le matin", ar: "الصباح", zh: "早上" },
  },
  at_the_table: {
    ids: ["tbl_plate", "tbl_cup", "tbl_spoon", "evr_eat", "wnt_more", "wnt_done"],
    hook: "topic",
    topic: { en: "dinner", sv: "middagen", de: "das Abendessen", es: "la cena", fr: "le dîner", ar: "العشاء", zh: "吃饭" },
  },
  feelings: {
    ids: ["emo_happy", "emo_sad", "emo_angry", "emo_tired", "emo_scared", "emo_calm"],
    hook: "topic",
    topic: { en: "big feelings", sv: "stora känslor", de: "große Gefühle", es: "las emociones", fr: "les émotions", ar: "المشاعر", zh: "情绪" },
  },
  little_sentences: {
    ids: ["snt_i_love_you", "snt_well_done", "snt_lets_go", "snt_wait", "snt_watch_out", "snt_see_you_soon"],
    hook: "topic",
    topic: { en: "little sentences", sv: "små meningar", de: "kleine Sätze", es: "frases cortas", fr: "petites phrases", ar: "جمل صغيرة", zh: "小短句" },
  },
};

export type ListId = keyof typeof LISTS;

/** The story deck's three word moments. */
export const STORY_WORDS = { w1: "grt_hello", w2: "grt_thank_you", w3: "snt_i_love_you" };
