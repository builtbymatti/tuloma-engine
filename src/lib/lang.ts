import type { Lang } from "./types";

/** Language names as each language writes them, for text set in that language. */
export const LANG_NAMES: Record<Lang, Record<Lang, string>> = {
  en: { en: "English", es: "Spanish", fr: "French", de: "German", sv: "Swedish", ar: "Arabic", zh: "Chinese" },
  es: { en: "inglés", es: "español", fr: "francés", de: "alemán", sv: "sueco", ar: "árabe", zh: "chino" },
  fr: { en: "anglais", es: "espagnol", fr: "français", de: "allemand", sv: "suédois", ar: "arabe", zh: "chinois" },
  de: { en: "Englisch", es: "Spanisch", fr: "Französisch", de: "Deutsch", sv: "Schwedisch", ar: "Arabisch", zh: "Chinesisch" },
  sv: { en: "engelska", es: "spanska", fr: "franska", de: "tyska", sv: "svenska", ar: "arabiska", zh: "kinesiska" },
  ar: { en: "الإنجليزية", es: "الإسبانية", fr: "الفرنسية", de: "الألمانية", sv: "السويدية", ar: "العربية", zh: "الصينية" },
  zh: { en: "英语", es: "西班牙语", fr: "法语", de: "德语", sv: "瑞典语", ar: "阿拉伯语", zh: "中文" },
};

/** "in Swedish", "auf Schwedisch", "بالسويدية", "用瑞典语" */
export function inLang(caption: Lang, target: Lang): string {
  const name = LANG_NAMES[caption][target];
  switch (caption) {
    case "en": return `in ${name}`;
    case "es": return `en ${name}`;
    case "fr": return `en ${name}`;
    case "de": return `auf ${name}`;
    case "sv": return `på ${name}`;
    case "ar": return `بال${name.replace(/^ال/, "")}`;
    case "zh": return `用${name}`;
  }
}

export const RTL: Record<Lang, boolean> = { en: false, es: false, fr: false, de: false, sv: false, ar: true, zh: false };
export const dirOf = (l: Lang): "ltr" | "rtl" => (RTL[l] ? "rtl" : "ltr");
