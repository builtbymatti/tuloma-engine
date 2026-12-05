# Tuloma Engine

Makes and posts Instagram and TikTok carousels and reels for [Tuloma](https://tuloma.app), a calm language app for children aged 4 to 6. Hermes (Nous Research's agent) calls it from Discord, writes the hooks, shows the team a contact sheet, and on a yes the engine posts or schedules through Blotato.

Every word, picture and voice comes from the app itself. The engine reads the content manifest the app downloads, checks it every six hours, and uses new words as soon as they ship. Slides use the app's look: paper tone, white word cards, Quicksand for words, terracotta progress dots.

## Install

On the machine Hermes runs on (a Linux VPS or a Mac):

```bash
git clone https://github.com/builtbymatti/tuloma-engine ~/tuloma-engine
cd ~/tuloma-engine
./setup.sh --yes
```

That's all. `setup.sh`:
1. Uses Node 22+ if the machine has it; otherwise downloads Node into `.runtime/`, with no system changes.
2. Installs the dependencies and Chromium, which renders the slides.
3. On Linux, if it runs as root (or with passwordless sudo), installs Chromium's libraries and the Noto fonts for the Chinese and Arabic slides.
4. Creates `.env` with a random `ENGINE_TOKEN`.
5. Gets the Blotato key: from `BLOTATO_API_KEY` in the environment, else from Hermes' `~/.hermes/.env`, else it asks (without `--yes`).
6. Checks which Instagram and TikTok accounts posts go to.
7. Starts the engine:
   - with systemd on Linux, or launchd on a Mac, so it starts on boot and restarts on crashes;
   - with no service manager, Hermes starts the engine itself over stdio.
8. Connects Hermes: adds the `tuloma` MCP server to `~/.hermes/config.yaml` (after a backup), saves the token, and installs the `tuloma-content` skill.
9. Ends with a check that lists anything left to fix.

Run it again any time: it keeps what's set and fixes what isn't. Afterwards, **run `/reload mcp` in Discord** (or start a new Hermes session) so Hermes sees the tools.

### Installing it through Hermes

Send Hermes this:

> Clone https://github.com/builtbymatti/tuloma-engine into ~/tuloma-engine and run `./setup.sh --yes` there with your terminal tool. Show me the last 25 lines of its output. Then I'll run /reload mcp.

Hermes' terminal has to run on the host (the `local` backend), not in a sandbox container, so the engine ends up next to Hermes. The Blotato key comes from Hermes' own `~/.hermes/.env`. Then say to Hermes: *"Make a reference deck, German for Swedish-speaking families, bedtime words, and show me."* Answer *"post it tonight"* and it's scheduled.

To check everything later:

```bash
npm run engine -- doctor
```

### What it needs

- **A Blotato API key** (my.blotato.com > Settings > API; the API needs a paid Blotato plan), with Instagram and TikTok connected in Blotato. If several accounts per platform are connected, set `BLOTATO_INSTAGRAM_ACCOUNT_ID` / `BLOTATO_TIKTOK_ACCOUNT_ID` in `.env`.
- **About 2 GB of RAM** while rendering, and about 1 GB of disk: the app's content, Chromium and Node.
- **Outgoing internet only:**
  - the app's content (Cloudflare R2);
  - Blotato;
  - Fontshare, once, for the Sentient font.

  The engine listens on 127.0.0.1, so no ports need opening.

### Hermes on a different machine

Run `./setup.sh` on the engine's machine, set `HOST=0.0.0.0` in its `.env`, and print the three steps for the Hermes machine with:

```bash
npm run engine -- connect-hermes --print --url http://<engine machine's Tailscale or LAN address>:3100/mcp
```

The token still protects it.

## What Hermes gets

**The MCP server `tuloma`:**

| Tool | Does |
|---|---|
| `overview` | Deck types and when to use each, word lists, the 65 lessons, and whether posting is set up |
| `find_words` | Search the 520 words in any language; returns concept ids |
| `create_deck` | Renders a carousel. Only `type`, `target`, `home` are required. `preview: true` returns the contact sheet as an image |
| `create_reel` | Renders a listen-and-repeat video with the app's voice |
| `post_deck` | Uploads to Blotato and posts or schedules on Instagram and TikTok: `when` is `now`, `next_free_slot` or a time with offset |
| `get_posts` | Whether posts went out, with public links or the failure reason |
| `get_deck`, `list_decks` | Earlier decks and where each was posted |

**The skill `tuloma-content`,** installed in `~/.hermes/skills/marketing/`. It is the playbook Hermes follows:
- Make the deck and show the sheet in Discord.
- Post only after a yes.
- Pick 20:30 in the family's timezone when nobody names a time.
- Keep a weekly mix: 3 reference decks, 1 story or callout, 1 reel.

To make it run itself, add a daily job in Hermes:

```bash
hermes cron create "every day at 9am" "Use the tuloma-content skill: make today's deck and show it here for approval." --skill tuloma-content --deliver discord:#marketing
```

Hermes' cron docs don't say whether a scheduled run can attach images. If the sheet doesn't appear in that channel, ask Hermes "show me today's deck" and it will post the sheet.

## Deck types

| Type | What it is | Job |
|---|---|---|
| `reference` | One word per slide from the app, both languages, pronunciation hint, "save this" at the end | Conversion. Post this most. |
| `callout` | "If you speak Arabic at home and your kid starts Kita soon, read this" + 10 day-one words | Highest intent. One per language combination. |
| `story` | Second-person family story ("Your daughter is 5. Her grandmother only speaks Swedish."), app on slide 2 | Reach. |
| `manifesto` | What Tuloma refused to add: no streaks, no points, no red X… | Shares and comments. Use sparingly. |
| reel | The word cards as a ~30 s video, each word said twice by the app's voice | TikTok and Reels reach. |

Rules baked in:
- Slide 1 names a person.
- 6 to 8 slides, which also keeps every deck within Instagram's 10-image carousel limit.
- The app is named once and late, and the only slide call to action is "save this".
- The caption carries the install line and the search keywords.
- Instagram gets 1080×1350 images and the caption with every word listed. TikTok gets 1080×1920 images, a title and a short caption, and TikTok adds a sound to photo posts.

### Who writes what

**Hermes writes:**
- the hook on every deck and reel;
- the whole script on every story deck;

following the writing brief in its skill (also in `overview.writing`): hook shapes, story structure, and angles to rotate.

**The engine keeps:**
- the app's words, pictures and voice;
- the layout;
- the captions with the install line and keywords;
- the save slide.

**The engine enforces the rules on what Hermes writes:**
- No app name and no hashtags on slide 1.
- In a story, the app is named once.
- A story has 4 to 8 slides, and at least one shows a word from the app.
- A hook is refused when it is close to one already posted in that language. The comparison ignores numbers and language names, so "8 German words a 5-year-old will butcher" repeats "6 Spanish words a 5-year-old will butcher". `reuseHook: true` overrides it.

**When Hermes writes nothing, the engine falls back to its templates:**
- It rotates the template hooks so the last one posted doesn't come back.
- It adds a note to the result when a template was already posted.

## How posting works

`post_deck` asks Blotato for an upload address, sends the deck's images (or the reel) straight from this machine, then creates one post per platform. The machine never has to be reachable from the internet.

Each TikTok post carries the fields TikTok requires: privacy, comments, duet and stitch on, and the disclosure flags. Defaults live in `.env`:

| Setting | Default | Meaning |
|---|---|---|
| `TIKTOK_PRIVACY` | `PUBLIC_TO_EVERYONE` | `SELF_ONLY` makes every post private, useful for a first test |
| `TIKTOK_AUTO_MUSIC` | `true` | TikTok picks a sound for photo carousels |
| `TIKTOK_AI_LABEL` | `false` | TikTok's "AI-generated" label |
| `TIKTOK_YOUR_BRAND` | `false` | TikTok's "Promotional content" label for promoting your own business |

A deck is posted once per platform. A repeat needs `again: true`. Uploads are cached, so a repeat doesn't upload again.

First test, privately:

```bash
npm run engine -- deck '{"type":"reference","target":"de","home":"sv","list":"bedtime"}'
npm run engine -- post <id> '{"when":"now","platforms":["tiktok"],"tiktokPrivacy":"SELF_ONLY"}'
npm run engine -- posts <id>
```

## HTTP API

Same functions, for scripts. Everything under `/v1` needs `Authorization: Bearer <ENGINE_TOKEN>` (in `.env`).

```
GET  /health
GET  /v1/overview
GET  /v1/words?query=cat&lesson=lesson_02_animals
POST /v1/decks               {"type":"reference","target":"de","home":"sv","list":"first_words"}
POST /v1/reels               {"target":"es","home":"en","list":"bedtime"}
GET  /v1/decks?limit=20&type=reference
GET  /v1/decks/:id
POST /v1/decks/:id/post      {"when":"2026-12-06T20:30:00+01:00","platforms":["instagram","tiktok"]}
GET  /v1/decks/:id/posts
GET  /v1/posts
GET  /files/:deck/:file      slides, sheet.jpg, reel.mp4
POST /mcp                    MCP (streamable HTTP)
```

### Deck spec, all options

```jsonc
{
  "type": "reference",            // reference | callout | story | manifesto
  "target": "de",                 // language the child learns
  "home": "sv",                   // language at home, shown under each word
  "audience": "sv",               // language of slide text and caption (default: home)
  "list": "first_words",          // first_words, day_one, bedtime, morning, at_the_table, feelings, little_sentences
  "lesson": "lesson_02_animals",  // or one of the app's lessons
  "words": ["fam_mother+fam_father", "ani_dog"],  // or exact ids; "a+b" puts two on one slide
  "count": 6,                     // word slides in a reference deck, 4 to 8
  "hook": "Words a 5-year-old will absolutely butcher in German",
  "hookVariant": "butcher",       // first | butcher | before_school | topic
  "sub": "For kids who speak Swedish",
  "age": 5, "school": "Kita", "city": "Berlin",
  "hints": { "ani_cat": "KAT-se" },  // pronunciation for the audience (Chinese gets pinyin automatically)
  "slides": [{ "text": "…", "sub": "…", "word": "grt_hello", "otter": "welcome" }],  // story/manifesto: your own script
  "save": { "title": "Save this.", "sub": "…" },
  "caption": "…",                 // replaces the generated caption
  "hashtags": ["#bilingualkids"],
  "sizes": ["tiktok", "instagram"]
}
```

## Commands

In the engine's folder:

```bash
npm run engine -- doctor                    # check everything
npm run engine -- demo                      # one deck of every type
npm run engine -- accounts                  # Blotato accounts and where posts go
npm run engine -- connect-hermes            # (re)connect Hermes on this machine
npm run engine -- blotato-key-from-hermes   # copy BLOTATO_API_KEY from ~/.hermes/.env
npm run engine -- sync                      # check the app's content now
./setup.sh uninstall                        # stop and remove the background service
```

**Logs and restarting the service:**

| Where | Logs | Restart |
|---|---|---|
| Linux as root | `journalctl -u tuloma-engine` | `systemctl restart tuloma-engine` |
| Linux as a user | `journalctl --user -u tuloma-engine` | `systemctl --user restart tuloma-engine` |
| Mac | `~/Library/Logs/tuloma-engine.log` | `launchctl kickstart -k gui/$(id -u)/com.elmastudio.tuloma-engine` |

**Updating:** run `git pull`, then `./setup.sh --yes`.

**Docker:** there's a `Dockerfile` and `docker-compose.yml` if you'd rather run the engine in a container. In that case, connect Hermes with `connect-hermes --print`.

**Over stdio:** for an MCP client that starts the engine itself, use `bin/tuloma-mcp`. Don't use `npm run`: its banner breaks the protocol.

## Before posting in a new language

The slide and caption sentences in `src/lib/decks/copy.ts` were written once per language. Have a native speaker read one deck of each type per audience language. The words themselves come from the app.
