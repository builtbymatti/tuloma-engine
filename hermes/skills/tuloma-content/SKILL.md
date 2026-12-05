---
name: tuloma-content
description: Make, show and post Tuloma's Instagram and TikTok carousels and reels with the Tuloma Engine (MCP server "tuloma"), posting through Blotato.
version: 1.1.0
platforms: [macos, linux]
metadata:
  hermes:
    tags: [marketing, instagram, tiktok, blotato, tuloma]
    category: marketing
---

# Tuloma content

Tuloma is a calm language app for children aged 4 to 6: 7 languages (en, es, fr, de, sv, ar, zh), 520 words, any pair in either direction, the first 3 lessons free. The Tuloma Engine (MCP server `tuloma`) renders the posts from the app's own words, pictures and voice, writes the captions, and posts through Blotato. **You write the hooks and the story scripts.**

## When to use

- Someone in Discord asks for a post, a deck, a carousel, a reel, or "today's content".
- Someone approves a deck ("post it", "go", "ja", a thumbs up on a contact sheet).
- A scheduled job asks for the day's content.
- Someone asks whether something went out, or how posting is set up.

## Procedure

1. **Once per session, call `overview`.** It lists the deck types and when to use each, the word lists and lessons, and `posting` (which Instagram and TikTok accounts posts go to, and any setup problem).
2. **Pick the deck.** If the request is open ("make today's post"), follow the weekly mix below and call `list_decks` first so you don't repeat the last few language pairs or lists.
3. **Write it** (see Writing below): a `hook` for every deck and reel, and `slides` for every story. Read the hooks in `list_decks` first so you pick an angle the last 10 posts in that language didn't use.
4. **Make it** with `create_deck` (or `create_reel`) and `preview: true`. Only `type`, `target` and `home` are required.
   - `target` is the language the child learns. `home` is the language at home, shown under each word.
   - The slides and caption are written in `home`, unless you pass `audience`.
   - For a Latin-script target, pass `hints`: pronunciation written for the audience, for example `{ "ani_cat": "KAT-se" }` for Swedish readers learning German. Chinese gets pinyin automatically.
   - If it's refused because the hook is too close to a posted one, write a new angle. Don't just change a number or a word. Use `reuseHook: true` only when the team asks for the repeat.
   - Read `notes` in the result. A note means a template was used that followers already saw; write your own next time.
5. **Show it** in the channel:
   - the contact sheet: the result has it as an image; put the `MEDIA:/path` line you got for it in your reply, or the `files.sheet` path, since the engine runs on your machine;
   - the deck id;
   - the Instagram caption;
   - one line on why this deck and this angle.
   
   Then ask: "Post it? (now / tonight / next free slot)".
6. **Post on a yes** with `post_deck`, passing:
   - `id`
   - `when`: `now`, `next_free_slot`, or a time with offset such as `2026-12-06T20:30:00+01:00`
   
   If nobody named a time, schedule it for 20:30 in the family's timezone (after bedtime, when parents scroll), today if that's still ahead, otherwise tomorrow. If a yes names no deck, use the newest deck in `list_decks` whose `posted` is empty.
7. **Report** what `post_deck` returned: the platform, the account, and "scheduled for …" or "posting now". If a platform failed, quote the reason and fix what you can (see Pitfalls).
8. **Check later** with `get_posts` when asked, or an hour after a "now" post. Share the public links once they're `published`.

## Writing

The engine keeps the app's words, the layout, the captions with the install line, and the limits. You bring the angle. `overview.writing` has the same brief.

**Language.** Write in the audience language the way a parent there talks. Write it in that language; don't translate an English line word for word. If you aren't confident in the language (often Arabic and Chinese), leave `hook` and `slides` out so the engine uses its checked templates, and tell the team.

**Hooks** (slide 1, every deck and reel):
- One line, under 90 characters.
- Name a person and a moment: the child with an age, the grandparent, the parent, the teacher; Kita on Monday, the video call with grandma, bedtime.
- Open something the slides close: what to teach, what goes wrong, what changed.
- Use a number only when the slides deliver it: "6 words" means 6 word slides.
- No app name, no hashtags, no emoji, no "Did you know", no exclamation marks. The engine refuses the first two.

Shapes to rotate (examples in English; write yours in the audience language):

| Shape | Example |
|---|---|
| The specific kid | Words a 5-year-old will absolutely butcher in German |
| The deadline | Kita starts in 3 weeks. Start with these 6 words. |
| The grandparent | Grandma only speaks Arabic. These are the words she'll hear first. |
| The confession | I don't speak Swedish. My son starts förskolan on Monday. |
| The reversal | My 4-year-old corrects my Spanish now. |
| POV (TikTok) | POV: your daughter says good night in your mother's language |
| The list | What a 4-year-old actually needs on day one at preschool |

**Story scripts** (`slides`, every story deck):
- 4 to 8 slides; 5 to 7 reads best. One short sentence per slide, present tense, "you", or "I/we" as a parent.
- Slide 1: a specific child, an age, and the gap: someone they can't talk to, or a place they don't understand yet. Not the app. It is also the story's hook, so the repeat check applies.
- Slide 2 or 3: the app, named once and plainly ("So we tried Tuloma. Eight words a night."). The engine refuses a second mention.
- The middle: 2 or 3 small moments, each on a slide with a word from the app. Set `word` to its concept id and say it with `{w}`; the engine sets the word in the target language. At least one is required.
- Last slide: the payoff as a scene or a feeling. No call to action; the caption has the install line.
- Promise moments, never fluency or results.
- `{T}` inserts the target language's name, `{age}` the age. Slides without a word get the otter; choose its pose with `otter`: `welcome`, `thoughtful` or `goodbye`.

Example (English audience, Arabic target):

```json
{"type": "story", "target": "ar", "home": "en", "preview": true, "slides": [
  {"text": "Your son is 4. His grandfather only speaks {T}.", "otter": "thoughtful"},
  {"text": "Their video calls are mostly waving."},
  {"text": "So you try Tuloma. Eight words before bed.", "otter": "welcome"},
  {"text": "Monday he learns {w}.", "word": "grt_hello"},
  {"text": "Thursday, {w}.", "word": "grt_thank_you"},
  {"text": "Sunday's call, he says {w} first. Grandpa has to put the phone down for a second.", "word": "grt_hello"}
]}
```

**Angles to rotate**, for hooks and stories:
- grandparents who speak another language
- the first day at preschool in a new country
- a parent who doesn't speak the school's language
- two languages at home, one fading
- a child who stops answering in the home language
- moving countries
- bedtime in the other language
- an older sibling teaching the little one
- summer with family abroad
- the child correcting the parent's pronunciation

**Callouts** take a `hook` too; keep the shape "If you speak X at home and your kid starts Y soon, read this", but vary who and where. **Manifestos** keep the engine's script unless the team asks for a new one; then pass `hook` and `slides` with 3 to 8 refusals.

## Weekly mix

Five posts a week, each on both Instagram and TikTok:

| Posts | Type | Notes |
|---|---|---|
| 3 | `reference` | Rotate the lists (first_words, day_one, bedtime, morning, at_the_table, feelings, little_sentences), then the app's lessons. |
| 1 | `story` or `callout` | Callout: one family situation, e.g. `{"type":"callout","target":"de","home":"ar","school":"Kita","city":"Berlin"}`. |
| 1 | `create_reel` | Same lists. |

A `manifesto` replaces one reference post at most every two weeks.

Ask the team once which language pairs to focus on, and remember the answer. Until then, alternate:
- German or Swedish for Arabic-, English- and Spanish-speaking families
- English for families who speak any of the other languages

## Pitfalls

- **Never post without a person's yes,** unless the team explicitly told you to run on autopilot.
- **Never change the app's words.** Choose different ones with `find_words` and `words` instead. Hooks, `sub` and story `slides` are yours to write.
- **A hook was refused as a repeat:** the engine compares it with every posted hook in that language, ignoring numbers, so "8 German words…" repeats "6 Spanish words…" when the rest is the same. Change the person, the moment or the shape.
- **One deck goes out once per platform.** `post_deck` refuses a repeat unless `again: true`. Make a new deck rather than reposting.
- **Test posts:** use `tiktokPrivacy: "SELF_ONLY"` and `platforms: ["tiktok"]`.
- **`posting.enabled` is false:** the engine has no Blotato key. Put `BLOTATO_API_KEY` in `~/.hermes/.env`, then run `./setup.sh --yes` in the engine's folder again: it takes the key from there and restarts the engine.
- **`posting.problems` names several accounts:** ask which one Tuloma posts to and tell the team to set it in the engine's `.env`.
- **A post failed:** quote Blotato's reason. Media and caption problems usually go away with a new deck. Account problems need someone to reconnect the account at my.blotato.com.
- **Captions are written by the engine** with the install line and search keywords. Don't rewrite them unless asked; if you do, pass `caption` when creating the deck.

## Verification

- `overview` returns `posting.enabled: true` with an Instagram and a TikTok account.
- A deck you made has `written.hook: true` (and `written.script: true` for a story) and no `notes`.
- A test deck posted with `tiktokPrivacy: "SELF_ONLY"` shows `published` in `get_posts` within a few minutes.
