import fs from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { createDeck, createReel, findWords, getDeck, listDecks, overview, type DeckResult } from "./lib/engine";
import { DeckSpec, ReelSpec } from "./lib/decks/schema";
import { PostSpec, postDeck, postingStatus, refreshPosts } from "./lib/publish";

const INSTRUCTIONS = `Tuloma Engine makes and posts Instagram and TikTok carousels and reels for Tuloma, a calm language app for children aged 4 to 6 (7 languages, 520 words, any pair in either direction, first 3 lessons free).

Making:
- Default to create_deck type "reference": one word from the app per slide, saveable. It converts best. Rotate language pairs and lists.
- "callout" for a specific family (home language + school language), "story" for reach, "manifesto" at most every two weeks. create_reel makes a video with the app's own voice.
- Words always come from the app. find_words gives concept ids. Pass pronunciation hints (written for the audience) in hints for Latin-script targets; Chinese gets pinyin automatically.

Writing: write hook for every deck and slides for every story, in the audience language, following overview.writing. Check list_decks for the hooks already posted and pick a new angle; create_deck refuses a hook close to a posted one. Read notes in the result: they say when a template was used that followers already saw.

Showing: call create_deck with preview: true. The result carries the contact sheet as an image; show it to the team (in Discord, reply with the MEDIA:/path line you get for it, or the local files.sheet path when you run on the same machine) together with the Instagram caption, and ask for a go.

Posting: post_deck uploads the slides to Blotato and posts or schedules them on Instagram and TikTok. Only post after a person said yes, unless the team told you to run on autopilot. when is 'now', 'next_free_slot' or a time with offset. Use tiktokPrivacy SELF_ONLY for a test post. get_posts tells you whether posts went out. overview.posting says whether posting is set up.`;

function summary(r: DeckResult) {
  return {
    id: r.id, type: r.type, slides: r.slides, target: r.target, home: r.home, audience: r.audience,
    lesson: r.lesson, list: r.list, words: r.words,
    preview: r.media.sheet, media: r.media, files: r.files,
    caption: r.caption, tiktokTitle: r.tiktokTitle, altText: r.altText,
    hook: r.hook, written: r.written, notes: r.notes,
  };
}

const json = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] });

async function withPreview(r: DeckResult, preview?: boolean) {
  const out = json(summary(r));
  if (!preview) return out;
  const data = fs.readFileSync(r.files.sheet).toString("base64");
  return { content: [...out.content, { type: "image" as const, data, mimeType: "image/jpeg" }] };
}

function failure(e: unknown) {
  const message = e instanceof z.ZodError
    ? e.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ")
    : e instanceof Error ? e.message : String(e);
  return { isError: true, content: [{ type: "text" as const, text: message }] };
}

export function createMcpServer(): McpServer {
  const server = new McpServer({ name: "tuloma-engine", version: "1.0.0" }, { instructions: INSTRUCTIONS });

  server.registerTool("overview", {
    title: "What the engine can make",
    description: "Languages, deck types with when to use each, curated word lists, the app's 65 lessons, the content version, and whether posting through Blotato is set up. Call this first.",
    inputSchema: {},
  }, async () => json({ ...overview(), posting: await postingStatus() }));

  server.registerTool("find_words", {
    title: "Find words from the app",
    description: "Search the app's 520 words by any language or concept id, or list a lesson. Returns concept ids, the word in all 7 languages, pinyin, and which languages have a recording.",
    inputSchema: {
      query: z.string().optional().describe("Text in any language, e.g. 'cat', 'Katze', 'pee'."),
      lesson: z.string().optional().describe("A lesson id from overview, e.g. lesson_62_how_i_feel."),
      limit: z.number().int().min(1).max(100).optional(),
    },
  }, async (args) => {
    try { return json(findWords(args)); } catch (e) { return failure(e); }
  });

  server.registerTool("create_deck", {
    title: "Make a carousel",
    description: "Render a carousel for Instagram (1080×1350) and TikTok (1080×1920) with captions for both. Only type, target and home are required; everything else is filled from the app's content. Takes a few seconds.",
    inputSchema: {
      ...DeckSpec.shape,
      preview: z.boolean().optional().describe("Also return the contact sheet as an image."),
    },
  }, async ({ preview, ...spec }) => {
    try { return await withPreview(await createDeck(spec), preview); } catch (e) { return failure(e); }
  });

  server.registerTool("create_reel", {
    title: "Make a listen-and-repeat reel",
    description: "A ~30 second 9:16 video: the word cards with the app's own voice saying each word twice. Post as a TikTok video or Instagram Reel.",
    inputSchema: {
      ...ReelSpec.shape,
      preview: z.boolean().optional(),
    },
  }, async ({ preview, ...spec }) => {
    try { return await withPreview(await createReel(spec), preview); } catch (e) { return failure(e); }
  });

  server.registerTool("get_deck", {
    title: "Get a deck",
    description: "Everything about a deck made earlier: media, local files, captions, and its posts.",
    inputSchema: { id: z.string(), preview: z.boolean().optional().describe("Also return the contact sheet as an image.") },
  }, async ({ id, preview }) => {
    const r = getDeck(id);
    if (!r) return failure(new Error(`No deck ${id}.`));
    const out = await withPreview(r, preview);
    return { content: [{ type: "text" as const, text: JSON.stringify({ ...summary(r), posts: await refreshPosts(id) }, null, 2) }, ...out.content.slice(1)] };
  });

  server.registerTool("list_decks", {
    title: "Recent decks",
    description: "The most recent decks, newest first, with their hooks, contact sheets and where each was posted (posted: {instagram: 'scheduled', ...}). Read the hooks before writing a new one. The newest deck without posts is usually the one waiting for a yes.",
    inputSchema: {
      limit: z.number().int().min(1).max(100).optional(),
      type: z.enum(["reference", "callout", "story", "manifesto", "reel"]).optional(),
    },
  }, async ({ limit, type }) => json(listDecks(limit ?? 20, type)));

  server.registerTool("post_deck", {
    title: "Post a deck through Blotato",
    description: "Uploads the deck's slides (or reel) to Blotato and posts or schedules it: Instagram gets the 4:5 carousel and caption, TikTok the 9:16 photo post with title, caption and an automatic sound. Refuses to post a deck twice to the same platform unless again is true. Only call after the team approved the deck.",
    inputSchema: PostSpec.shape,
  }, async (args) => {
    try {
      const r = await postDeck(args);
      return { ...json(r), ...(r.posts.every((p) => !p.ok) ? { isError: true } : {}) };
    } catch (e) { return failure(e); }
  });

  server.registerTool("get_posts", {
    title: "Where did it go out",
    description: "Status of posts made through post_deck, refreshed from Blotato: in-progress, scheduled, published (with the public link) or failed (with the reason). Pass a deck id, or nothing for the latest posts.",
    inputSchema: { id: z.string().optional().describe("A deck id.") },
  }, async ({ id }) => {
    try { return json(await refreshPosts(id)); } catch (e) { return failure(e); }
  });

  return server;
}
