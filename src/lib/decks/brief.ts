/**
 * The writing brief for whoever writes hooks and story scripts (Hermes).
 * The engine keeps the app's words, the layout, the captions and the limits;
 * the writer brings the angle. Served in overview.writing.
 */
export const WRITING_BRIEF = {
  who: "Write the hook for every deck and the whole script for every story. Leave captions, the save slide and the words to the engine.",
  language:
    "Write in the audience language the way a parent there talks. Write it in that language, don't translate an English line. " +
    "If you aren't confident in the language (often ar and zh), leave hook and slides out, the engine uses its checked templates, and tell the team.",
  hook: [
    "One line, under 90 characters.",
    "Name a person and a moment: the child with an age, the grandparent, the parent, the teacher; Kita on Monday, the video call with grandma, bedtime.",
    "Open something the slides close: what to teach, what goes wrong, what changed.",
    "Numbers only when the slides deliver them (6 words means 6 word slides).",
    "No app name, no hashtags, no emoji, no 'Did you know', no exclamation marks.",
    "Call list_decks first and use an angle the last 10 posts in this language didn't. The engine refuses near-repeats of posted hooks.",
  ],
  hookShapes: {
    specificKid: "Words a 5-year-old will absolutely butcher in German",
    deadline: "Kita starts in 3 weeks. Start with these 6 words.",
    grandparent: "Grandma only speaks Arabic. These are the words she'll hear first.",
    confession: "I don't speak Swedish. My son starts förskolan on Monday.",
    reversal: "My 4-year-old corrects my Spanish now.",
    pov: "POV: your daughter says good night in your mother's language",
    list: "What a 4-year-old actually needs on day one at preschool",
  },
  story: [
    "4 to 8 slides (5 to 7 reads best). One short sentence per slide, present tense, 'you' or 'I/we' as a parent.",
    "Slide 1: a specific child, an age, and the gap (someone they can't talk to, a place they don't understand yet). Not the app.",
    "Slide 2 or 3: the app, named once and plainly, e.g. 'So we tried Tuloma. Eight words a night.'",
    "Middle: 2 or 3 small moments, each on a slide with a word from the app: set word to its concept id and say it with {w}.",
    "Last slide: the payoff as a scene or a feeling. No call to action; the caption carries the install line.",
    "Promise moments, never fluency or results ('fluent in a month' breaks trust).",
    "Slides without a word can show the otter: otter 'welcome', 'thoughtful' or 'goodbye'.",
  ],
  angles: [
    "grandparents who speak another language",
    "the first day at preschool in a new country",
    "a parent who doesn't speak the school's language",
    "two languages at home, one fading",
    "a child who stops answering in the home language",
    "moving countries",
    "bedtime in the other language",
    "an older sibling teaching the little one",
    "summer with family abroad",
    "the child correcting the parent's pronunciation",
  ],
  storyExample: [
    { text: "Your son is 4. His grandfather only speaks {T}.", otter: "thoughtful" },
    { text: "Their video calls are mostly waving." },
    { text: "So you try Tuloma. Eight words before bed.", otter: "welcome" },
    { text: "Monday he learns {w}.", word: "grt_hello" },
    { text: "Thursday, {w}.", word: "grt_thank_you" },
    { text: "Sunday's call, he says {w} first. Grandpa has to put the phone down for a second.", word: "grt_hello" },
  ],
};
