import { LANG_NAMES, inLang } from "../lang";
import type { Lang } from "../types";

/**
 * Every line the engine writes on a slide or into a caption, per audience
 * language. Words themselves always come from the app. Hermes can override
 * any line per deck; these are the defaults it falls back to.
 *
 * Placeholders in story lines ({w1}, {w2}, {w3}) are replaced by the word in
 * the target language, set in the app's word font.
 */

export type HookVariant = "first" | "butcher" | "before_school" | "topic";

interface Ctx { n: number; t: Lang; h: Lang; age: number; school: string; topic: string }

export interface DeckCopy {
  hooks: Record<HookVariant, (c: Ctx) => string>;
  /** Line under the hook naming who it's for. */
  forKids: (h: Lang) => string;
  saveTitle: string;
  saveSub: (words: number) => string;
  defaultSchool: string;
  callout: (c: Ctx & { city?: string }) => string;
  calloutSub: (c: Ctx) => string;
  manifesto: { title: string; sub: string; items: [string, string][]; closer: [string, string] };
  /** Second person: the reader pictures their own child. Three word slots in the target language. */
  story: { lines: [string, string][] };
  caption: {
    install: (words: number) => string;
    save: string;
    keywords: (t: Lang) => string;
    hashtags: string[];
  };
}

const N = (l: Lang, t: Lang) => LANG_NAMES[l][t];

export const COPY: Record<Lang, DeckCopy> = {
  en: {
    hooks: {
      first: (c) => `The first ${c.n} ${N("en", c.t)} words to teach a ${c.age}-year-old`,
      butcher: (c) => `${c.n} ${N("en", c.t)} words a ${c.age}-year-old will absolutely butcher`,
      before_school: (c) => `${c.n} ${N("en", c.t)} words to know before ${c.school} starts`,
      topic: (c) => `${c.n} ${N("en", c.t)} words: ${c.topic.charAt(0).toLowerCase()}${c.topic.slice(1)}`,
    },
    forKids: (h) => `For kids who speak ${N("en", h)}`,
    saveTitle: "Save this.",
    saveSub: (w) => `All ${w} words are in Tuloma. The first 3 lessons are free.`,
    defaultSchool: "preschool",
    callout: (c) => `If you speak ${N("en", c.h)} at home and your kid starts ${c.school}${c.city ? ` in ${c.city}` : ""} soon, read this.`,
    calloutSub: (c) => `${c.n} ${N("en", c.t)} words for day one`,
    manifesto: {
      title: "We built a language app for 4-year-olds.",
      sub: "Here's what we left out.",
      items: [
        ["No streaks.", "Nothing to come back for at a set hour."],
        ["No points. No coins.", "Nothing to win, nothing to lose."],
        ["No confetti.", "A right answer gets a soft sound. That's it."],
        ["No red X.", "A wrong tap dims and shakes gently. Every round ends on the right answer."],
        ["No ads.", "Not one."],
        ["No English in the middle.", "Swedish from Arabic, German from French. Any pair, either way."],
      ],
      closer: ["Just 8 words a night.", "Tuloma"],
    },
    story: {
      lines: [
        ["Your daughter is {age}. Her grandmother only speaks {T}.", ""],
        ["So you open Tuloma.", "Eight words a night. No streaks, no points."],
        ["Week one: {w1}.", ""],
        ["Week two: {w2}.", ""],
        ["Week three, she climbs into her grandmother's lap and says {w3}.", ""],
        ["Grandma cries. So do you.", ""],
        ["That's the whole app.", ""],
      ],
    },
    caption: {
      install: (w) => `All ${w} words are in Tuloma. The first 3 lessons are free, link in bio.`,
      save: "Save this for tonight.",
      keywords: (t) => `${N("en", t)} for kids · first ${N("en", t)} words · bilingual kids · toddler language learning`,
      hashtags: ["#bilingualkids", "#raisingbilingualkids", "#firstwords", "#languagelearningforkids"],
    },
  },

  sv: {
    hooks: {
      first: (c) => `De första ${c.n} orden ${inLang("sv", c.t)} att lära en ${c.age}-åring`,
      butcher: (c) => `${c.n} ord ${inLang("sv", c.t)} som varje ${c.age}-åring uttalar fel`,
      before_school: (c) => `${c.n} ord ${inLang("sv", c.t)} att kunna innan ${c.school} börjar`,
      topic: (c) => `${c.n} ord ${inLang("sv", c.t)}: ${c.topic.toLowerCase()}`,
    },
    forKids: (h) => `För barn som pratar ${N("sv", h)}`,
    saveTitle: "Spara den här.",
    saveSub: (w) => `Alla ${w} ord finns i Tuloma. De tre första lektionerna är gratis.`,
    defaultSchool: "förskolan",
    callout: (c) => `Om ni pratar ${N("sv", c.h)} hemma och barnet snart börjar ${c.school}${c.city ? ` i ${c.city}` : ""}, läs det här.`,
    calloutSub: (c) => `${c.n} ord ${inLang("sv", c.t)} för första dagen`,
    manifesto: {
      title: "Vi byggde en språkapp för fyraåringar.",
      sub: "Det här valde vi bort.",
      items: [
        ["Inga streaks.", "Inget att komma tillbaka till på en viss tid."],
        ["Inga poäng. Inga mynt.", "Inget att vinna, inget att förlora."],
        ["Ingen konfetti.", "Rätt svar får ett mjukt ljud. Det är allt."],
        ["Inget rött kryss.", "Fel tryck tonas ner och skakar lite. Varje runda slutar på rätt svar."],
        ["Ingen reklam.", "Inte en enda."],
        ["Ingen engelska emellan.", "Svenska från arabiska, tyska från franska. Vilket par som helst, åt båda hållen."],
      ],
      closer: ["Bara 8 ord om kvällen.", "Tuloma"],
    },
    story: {
      lines: [
        ["Din dotter är {age}. Hennes mormor pratar bara {t}.", ""],
        ["Så ni öppnar Tuloma.", "Åtta ord om kvällen. Inga streaks, inga poäng."],
        ["Vecka ett: {w1}.", ""],
        ["Vecka två: {w2}.", ""],
        ["Vecka tre kryper hon upp i mormors knä och säger {w3}.", ""],
        ["Mormor gråter. Du också.", ""],
        ["Det är hela appen.", ""],
      ],
    },
    caption: {
      install: (w) => `Alla ${w} ord finns i Tuloma. De tre första lektionerna är gratis, länk i bion.`,
      save: "Spara till i kväll.",
      keywords: (t) => `${N("sv", t)} för barn · första orden ${inLang("sv", t)} · flerspråkiga barn · språk för små barn`,
      hashtags: ["#flerspråkigabarn", "#tvåspråkig", "#förskola", "#barnochspråk"],
    },
  },

  de: {
    hooks: {
      first: (c) => `Die ersten ${c.n} Wörter ${inLang("de", c.t)} für ein ${c.age}-jähriges Kind`,
      butcher: (c) => `${c.n} Wörter ${inLang("de", c.t)}, die jedes ${c.age}-jährige Kind herrlich falsch ausspricht`,
      before_school: (c) => `${c.n} Wörter ${inLang("de", c.t)}, bevor die ${c.school} anfängt`,
      topic: (c) => `${c.n} Wörter ${inLang("de", c.t)}: ${c.topic}`,
    },
    forKids: (h) => `Für Kinder, die ${N("de", h)} sprechen`,
    saveTitle: "Speicher dir das.",
    saveSub: (w) => `Alle ${w} Wörter gibt es in Tuloma. Die ersten 3 Lektionen sind kostenlos.`,
    defaultSchool: "Kita",
    callout: (c) => `Wenn ihr zu Hause ${N("de", c.h)} sprecht und euer Kind bald in die ${c.school}${c.city ? ` in ${c.city}` : ""} kommt, lest das.`,
    calloutSub: (c) => `${c.n} Wörter ${inLang("de", c.t)} für den ersten Tag`,
    manifesto: {
      title: "Wir haben eine Sprach-App für Vierjährige gebaut.",
      sub: "Das haben wir weggelassen.",
      items: [
        ["Keine Streaks.", "Nichts, wofür man zu einer bestimmten Uhrzeit zurückkommen muss."],
        ["Keine Punkte. Keine Münzen.", "Nichts zu gewinnen, nichts zu verlieren."],
        ["Kein Konfetti.", "Eine richtige Antwort bekommt einen leisen Ton. Das war's."],
        ["Kein rotes X.", "Ein falscher Tipp wird blasser und wackelt sanft. Jede Runde endet mit der richtigen Antwort."],
        ["Keine Werbung.", "Nicht eine."],
        ["Kein Englisch als Umweg.", "Schwedisch von Arabisch aus, Deutsch von Französisch aus. Jedes Paar, in beide Richtungen."],
      ],
      closer: ["Nur 8 Wörter am Abend.", "Tuloma"],
    },
    story: {
      lines: [
        ["Deine Tochter ist {age}. Ihre Oma spricht nur {T}.", ""],
        ["Also öffnet ihr Tuloma.", "Acht Wörter am Abend. Keine Streaks, keine Punkte."],
        ["Woche eins: {w1}.", ""],
        ["Woche zwei: {w2}.", ""],
        ["In Woche drei klettert sie Oma auf den Schoß und sagt {w3}.", ""],
        ["Oma weint. Du auch.", ""],
        ["Das ist die ganze App.", ""],
      ],
    },
    caption: {
      install: (w) => `Alle ${w} Wörter gibt es in Tuloma. Die ersten 3 Lektionen sind kostenlos, Link in der Bio.`,
      save: "Für heute Abend speichern.",
      keywords: (t) => `${N("de", t)} für Kinder · erste Wörter ${inLang("de", t)} · zweisprachig aufwachsen · Kita`,
      hashtags: ["#zweisprachigaufwachsen", "#mehrsprachigkeit", "#kita", "#sprachenlernen"],
    },
  },

  es: {
    hooks: {
      first: (c) => `Las primeras ${c.n} palabras ${inLang("es", c.t)} para tu peque de ${c.age} años`,
      butcher: (c) => `${c.n} palabras ${inLang("es", c.t)} que tu peque de ${c.age} años va a pronunciar fatal`,
      before_school: (c) => `${c.n} palabras ${inLang("es", c.t)} antes de que empiece ${c.school}`,
      topic: (c) => `${c.n} palabras ${inLang("es", c.t)}: ${c.topic.toLowerCase()}`,
    },
    forKids: (h) => `Para niños que hablan ${N("es", h)}`,
    saveTitle: "Guárdalo.",
    saveSub: (w) => `Las ${w} palabras están en Tuloma. Las 3 primeras lecciones son gratis.`,
    defaultSchool: "la guarde",
    callout: (c) => `Si en casa habláis ${N("es", c.h)} y tu peque empieza ${c.school}${c.city ? ` en ${c.city}` : ""} pronto, lee esto.`,
    calloutSub: (c) => `${c.n} palabras ${inLang("es", c.t)} para el primer día`,
    manifesto: {
      title: "Hicimos una app de idiomas para niños de 4 años.",
      sub: "Esto es lo que dejamos fuera.",
      items: [
        ["Sin rachas.", "Nada que te obligue a volver a una hora fija."],
        ["Sin puntos. Sin monedas.", "Nada que ganar, nada que perder."],
        ["Sin confeti.", "Una respuesta correcta suena suave. Y ya."],
        ["Sin X roja.", "Un toque equivocado se apaga y tiembla un poco. Cada ronda termina en la respuesta correcta."],
        ["Sin anuncios.", "Ni uno."],
        ["Sin inglés de por medio.", "Sueco desde árabe, alemán desde francés. Cualquier pareja, en los dos sentidos."],
      ],
      closer: ["Solo 8 palabras cada noche.", "Tuloma"],
    },
    story: {
      lines: [
        ["Tu hija tiene {age} años. Su abuela solo habla {t}.", ""],
        ["Así que abrís Tuloma.", "Ocho palabras cada noche. Sin rachas, sin puntos."],
        ["Semana uno: {w1}.", ""],
        ["Semana dos: {w2}.", ""],
        ["La semana tres se sube al regazo de su abuela y le dice {w3}.", ""],
        ["La abuela llora. Tú también.", ""],
        ["Eso es toda la app.", ""],
      ],
    },
    caption: {
      install: (w) => `Las ${w} palabras están en Tuloma. Las 3 primeras lecciones son gratis, enlace en la bio.`,
      save: "Guárdalo para esta noche.",
      keywords: (t) => `${N("es", t)} para niños · primeras palabras ${inLang("es", t)} · niños bilingües · idiomas para peques`,
      hashtags: ["#niñosbilingües", "#crianzabilingüe", "#aprenderidiomas", "#primeraspalabras"],
    },
  },

  fr: {
    hooks: {
      first: (c) => `Les ${c.n} premiers mots ${inLang("fr", c.t)} à apprendre à un enfant de ${c.age} ans`,
      butcher: (c) => `${c.n} mots ${inLang("fr", c.t)} qu'un enfant de ${c.age} ans va adorer mal prononcer`,
      before_school: (c) => `${c.n} mots ${inLang("fr", c.t)} à connaître avant ${c.school}`,
      topic: (c) => `${c.n} mots ${inLang("fr", c.t)} : ${c.topic.toLowerCase()}`,
    },
    forKids: (h) => `Pour les enfants qui parlent ${N("fr", h)}`,
    saveTitle: "Enregistre-le.",
    saveSub: (w) => `Les ${w} mots sont dans Tuloma. Les 3 premières leçons sont gratuites.`,
    defaultSchool: "la maternelle",
    callout: (c) => `Si vous parlez ${N("fr", c.h)} à la maison et que votre enfant entre bientôt à ${c.school}${c.city ? ` à ${c.city}` : ""}, lisez ça.`,
    calloutSub: (c) => `${c.n} mots ${inLang("fr", c.t)} pour le premier jour`,
    manifesto: {
      title: "On a fait une appli de langues pour les enfants de 4 ans.",
      sub: "Voilà ce qu'on a laissé de côté.",
      items: [
        ["Pas de séries.", "Rien qui oblige à revenir à heure fixe."],
        ["Pas de points. Pas de pièces.", "Rien à gagner, rien à perdre."],
        ["Pas de confettis.", "Une bonne réponse, c'est un son doux. C'est tout."],
        ["Pas de croix rouge.", "Une mauvaise réponse pâlit et tremble doucement. Chaque manche finit sur la bonne réponse."],
        ["Pas de pub.", "Pas une seule."],
        ["Pas d'anglais au milieu.", "Le suédois depuis l'arabe, l'allemand depuis le français. N'importe quelle paire, dans les deux sens."],
      ],
      closer: ["Juste 8 mots le soir.", "Tuloma"],
    },
    story: {
      lines: [
        ["Votre fille a {age} ans. Sa grand-mère ne parle que {t}.", ""],
        ["Alors vous ouvrez Tuloma.", "Huit mots le soir. Pas de séries, pas de points."],
        ["Semaine un : {w1}.", ""],
        ["Semaine deux : {w2}.", ""],
        ["La troisième semaine, elle grimpe sur les genoux de sa grand-mère et lui dit {w3}.", ""],
        ["Mamie pleure. Vous aussi.", ""],
        ["C'est toute l'appli.", ""],
      ],
    },
    caption: {
      install: (w) => `Les ${w} mots sont dans Tuloma. Les 3 premières leçons sont gratuites, lien dans la bio.`,
      save: "Enregistre-le pour ce soir.",
      keywords: (t) => `${N("fr", t)} pour enfants · premiers mots ${inLang("fr", t)} · enfants bilingues · langues pour les petits`,
      hashtags: ["#enfantsbilingues", "#bilinguisme", "#maternelle", "#apprendreleslangues"],
    },
  },

  ar: {
    hooks: {
      first: (c) => `أول ${c.n} كلمات ${inLang("ar", c.t)} لطفل عمره ${c.age} سنوات`,
      butcher: (c) => `${c.n} كلمات ${inLang("ar", c.t)} سيخطئ فيها كل طفل عمره ${c.age} سنوات`,
      before_school: (c) => `${c.n} كلمات ${inLang("ar", c.t)} قبل أن تبدأ ${c.school}`,
      topic: (c) => `${c.n} كلمات ${inLang("ar", c.t)}: ${c.topic}`,
    },
    forKids: (h) => `للأطفال الذين يتكلمون ${N("ar", h)}`,
    saveTitle: "احفظوا هذا المنشور.",
    saveSub: (w) => `كل الكلمات الـ${w} موجودة في تولوما. أول ثلاثة دروس مجانية.`,
    defaultSchool: "الروضة",
    callout: (c) => `إذا كنتم تتكلمون ${N("ar", c.h)} في البيت وطفلكم سيدخل ${c.school}${c.city ? ` في ${c.city}` : ""} قريبًا، اقرؤوا هذا.`,
    calloutSub: (c) => `${c.n} كلمات ${inLang("ar", c.t)} لليوم الأول`,
    manifesto: {
      title: "صنعنا تطبيقًا للغات لأطفال في الرابعة.",
      sub: "وهذا ما تركناه عمدًا.",
      items: [
        ["بلا سلاسل أيام.", "لا شيء يجبرك على العودة في ساعة محددة."],
        ["بلا نقاط. بلا عملات.", "لا شيء لتربحه، ولا شيء لتخسره."],
        ["بلا قصاصات احتفال.", "الجواب الصحيح يأتيه صوت هادئ. هذا كل شيء."],
        ["بلا علامة خطأ حمراء.", "الضغطة الخاطئة تبهت وتهتز بلطف. وكل جولة تنتهي بالجواب الصحيح."],
        ["بلا إعلانات.", "ولا إعلان واحد."],
        ["بلا إنجليزية في الوسط.", "السويدية من العربية، والألمانية من الفرنسية. أي لغتين، في الاتجاهين."],
      ],
      closer: ["فقط 8 كلمات كل مساء.", "تولوما"],
    },
    story: {
      lines: [
        ["ابنتك عمرها {age} سنوات. جدتها لا تتكلم إلا {T}.", ""],
        ["فتفتحون تولوما.", "ثماني كلمات كل مساء. بلا نقاط وبلا ضغط."],
        ["الأسبوع الأول: {w1}.", ""],
        ["الأسبوع الثاني: {w2}.", ""],
        ["في الأسبوع الثالث تجلس في حضن جدتها وتقول لها {w3}.", ""],
        ["الجدة تبكي. وأنت أيضًا.", ""],
        ["هذا هو التطبيق كله.", ""],
      ],
    },
    caption: {
      install: (w) => `كل الكلمات الـ${w} موجودة في تولوما. أول ثلاثة دروس مجانية، والرابط في البايو.`,
      save: "احفظوه لهذا المساء.",
      keywords: (t) => `تعليم ${N("ar", t)} للأطفال · أول الكلمات ${inLang("ar", t)} · أطفال ثنائيو اللغة`,
      hashtags: ["#تعليم_الأطفال", "#أطفال_ثنائيي_اللغة", "#تعلم_اللغات", "#العربية_للأطفال"],
    },
  },

  zh: {
    hooks: {
      first: (c) => `教${c.age}岁孩子的前${c.n}个${N("zh", c.t)}词`,
      butcher: (c) => `${c.age}岁孩子一定会说错的${c.n}个${N("zh", c.t)}词`,
      before_school: (c) => `上${c.school}前要会的${c.n}个${N("zh", c.t)}词`,
      topic: (c) => `${c.n}个${N("zh", c.t)}词：${c.topic}`,
    },
    forKids: (h) => `给说${N("zh", h)}的孩子`,
    saveTitle: "先收藏。",
    saveSub: (w) => `全部${w}个词都在 Tuloma 里，前三课免费。`,
    defaultSchool: "幼儿园",
    callout: (c) => `如果你们在家说${N("zh", c.h)}，孩子${c.city ? `在${c.city}` : ""}马上要上${c.school}，看这个。`,
    calloutSub: (c) => `第一天用得上的${c.n}个${N("zh", c.t)}词`,
    manifesto: {
      title: "我们给4岁孩子做了一个语言应用。",
      sub: "这些东西我们故意没放。",
      items: [
        ["不打卡。", "不用在固定时间回来。"],
        ["没有积分，没有金币。", "没什么可赢，也没什么可输。"],
        ["没有彩带特效。", "答对了，只有一声轻轻的提示音。"],
        ["没有红叉。", "点错了，卡片会变淡、轻轻晃一下。每一轮都停在正确答案上。"],
        ["没有广告。", "一条都没有。"],
        ["中间不夹英语。", "从阿拉伯语学瑞典语，从法语学德语。任意两种语言，双向都行。"],
      ],
      closer: ["每晚只学8个词。", "Tuloma"],
    },
    story: {
      lines: [
        ["你女儿{age}岁。她外婆只会说{T}。", ""],
        ["于是你们打开了 Tuloma。", "每晚八个词，不打卡，不积分。"],
        ["第一周：{w1}。", ""],
        ["第二周：{w2}。", ""],
        ["第三周，她爬到外婆怀里，说了一句{w3}。", ""],
        ["外婆哭了。你也是。", ""],
        ["这就是整个应用。", ""],
      ],
    },
    caption: {
      install: (w) => `全部${w}个词都在 Tuloma 里，前三课免费，链接在主页。`,
      save: "先收藏，今晚一起学。",
      keywords: (t) => `儿童${N("zh", t)} · ${N("zh", t)}启蒙 · 双语宝宝 · 幼儿语言`,
      hashtags: ["#双语宝宝", "#儿童启蒙", "#海外华人", "#语言学习"],
    },
  },
};
