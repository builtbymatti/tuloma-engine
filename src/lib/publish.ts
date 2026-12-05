import { z } from "zod";
import { env, TIKTOK_PRIVACY } from "./env";
import { postsFor, recentPosts, savePost, type PostRow } from "./db";
import { BlotatoError, createPost, describeAccount, getPostStatus, resolveAccounts, uploadFile, type Platform, type PostBody } from "./blotato";
import { getDeck, type DeckResult } from "./engine";

/**
 * Posting a finished deck through Blotato. Hermes calls post_deck once the
 * team said yes; the engine uploads the slides, builds Blotato's request with
 * every field TikTok requires, and records the submission.
 */

export const PostSpec = z.object({
  id: z.string().describe("The deck id from create_deck or create_reel."),
  when: z.string().describe(
    "'now', 'next_free_slot' (the next open slot in Blotato's posting schedule), or a time with offset, e.g. '2026-12-06T20:30:00+01:00'.",
  ),
  platforms: z.array(z.enum(["instagram", "tiktok"])).min(1).optional().describe("Default: both."),
  tiktokPrivacy: z.enum(TIKTOK_PRIVACY).optional().describe("SELF_ONLY posts privately, for a test. Default from the engine's settings (public)."),
  again: z.boolean().optional().describe("Post a deck to a platform it was already posted or scheduled on."),
});
export type PostSpec = z.infer<typeof PostSpec>;

export interface PostOutcome {
  platform: Platform;
  ok: boolean;
  account?: string;
  submissionId?: string;
  status?: string;
  scheduledTime?: string;
  error?: string;
}

const ACTIVE = new Set(["in-progress", "scheduled", "published"]);

function schedule(when: string): Pick<PostBody, "scheduledTime" | "useNextFreeSlot"> {
  const w = when.trim().toLowerCase();
  if (w === "now") return {};
  if (w === "next_free_slot" || w === "next free slot") return { useNextFreeSlot: true };
  if (!/(z|[+-]\d\d:?\d\d)$/i.test(when.trim())) throw new BlotatoError(`"${when}" needs a timezone, e.g. 2026-12-06T20:30:00+01:00.`);
  const t = new Date(when);
  if (Number.isNaN(t.getTime())) throw new BlotatoError(`"${when}" isn't a time. Use 'now', 'next_free_slot' or an ISO time with offset.`);
  if (t.getTime() < Date.now() - 60_000) throw new BlotatoError(`${when} is in the past.`);
  return { scheduledTime: t.toISOString() };
}

function mediaFor(deck: DeckResult, platform: Platform): string[] {
  if (deck.files.video) return [deck.files.video];
  const files = deck.files[platform];
  if (!files?.length) throw new BlotatoError(`Deck ${deck.id} has no ${platform} images (it was rendered without that size).`);
  if (platform === "instagram" && files.length > 10) throw new BlotatoError(`Instagram carousels hold at most 10 images; this deck has ${files.length}.`);
  return files;
}

function target(deck: DeckResult, platform: Platform, privacy: string): PostBody["post"]["target"] {
  const video = Boolean(deck.files.video);
  if (platform === "instagram") {
    return { targetType: "instagram", ...(video ? { mediaType: "reel", shareToFeed: true } : {}), altText: deck.altText.slice(0, 1000) };
  }
  return {
    targetType: "tiktok",
    privacyLevel: privacy,
    disabledComments: false,
    disabledDuet: false,
    disabledStitch: false,
    isBrandedContent: false,
    isYourBrand: env.tiktokYourBrand,
    isAiGenerated: env.tiktokAiLabel,
    ...(video ? {} : { title: deck.tiktokTitle.slice(0, 90), autoAddMusic: env.tiktokAutoMusic }),
  };
}

export async function postDeck(input: unknown): Promise<{ deck: string; posts: PostOutcome[] }> {
  const spec = PostSpec.parse(input);
  const deck = getDeck(spec.id);
  if (!deck) throw new BlotatoError(`No deck ${spec.id}. list_decks shows recent ones.`);
  const platforms = spec.platforms ?? (["instagram", "tiktok"] as Platform[]);
  const when = schedule(spec.when);

  const already = postsFor(deck.id).filter((p) => ACTIVE.has(p.status));
  if (!spec.again) {
    const dup = platforms.filter((p) => already.some((a) => a.platform === p));
    if (dup.length) throw new BlotatoError(`Deck ${deck.id} is already ${dup.map((p) => `${already.find((a) => a.platform === p)!.status} on ${p}`).join(" and ")}. Pass again: true to post it once more.`);
  }

  const { accounts, problems } = await resolveAccounts();
  const outcomes: PostOutcome[] = [];
  for (const platform of platforms) {
    const account = accounts[platform];
    if (!account) {
      outcomes.push({ platform, ok: false, error: problems.find((p) => p.toLowerCase().includes(platform)) ?? `No ${platform} account.` });
      continue;
    }
    try {
      const mediaUrls: string[] = [];
      for (const f of mediaFor(deck, platform)) mediaUrls.push(await uploadFile(f));
      const body: PostBody = {
        post: {
          accountId: account.id,
          content: { text: deck.caption[platform], mediaUrls, platform },
          target: target(deck, platform, spec.tiktokPrivacy ?? env.tiktokPrivacy),
        },
        ...when,
      };
      const r = await createPost(body);
      const now = new Date().toISOString();
      const status = r.scheduledTime || when.scheduledTime ? "scheduled" : "in-progress";
      savePost({
        submissionId: r.postSubmissionId, deckId: deck.id, platform, accountId: account.id, requested: spec.when,
        scheduledTime: r.scheduledTime ?? when.scheduledTime ?? null, status, publicUrl: null, error: null, createdAt: now, updatedAt: now,
      });
      outcomes.push({ platform, ok: true, account: describeAccount(account), submissionId: r.postSubmissionId, status, scheduledTime: r.scheduledTime ?? when.scheduledTime });
    } catch (e) {
      outcomes.push({ platform, ok: false, account: describeAccount(account), error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { deck: deck.id, posts: outcomes };
}

/** Asks Blotato about every post of a deck that isn't settled yet, and returns them all. */
export async function refreshPosts(deckId?: string): Promise<PostRow[]> {
  const rows = deckId ? postsFor(deckId) : recentPosts(20);
  for (const row of rows) {
    if (row.status === "published" || row.status === "failed") continue;
    if (row.status === "scheduled" && row.scheduledTime && new Date(row.scheduledTime).getTime() > Date.now()) continue;
    try {
      const s = await getPostStatus(row.submissionId);
      Object.assign(row, {
        status: s.status, publicUrl: s.publicUrl ?? row.publicUrl, error: s.errorMessage ?? null,
        scheduledTime: s.scheduledTime ?? row.scheduledTime, updatedAt: new Date().toISOString(),
      });
      savePost(row);
    } catch { /* keep the last known state */ }
  }
  return rows;
}

/** What Hermes needs to know about posting before it offers to post. */
export async function postingStatus() {
  if (!env.blotatoKey) return { enabled: false, note: "Set BLOTATO_API_KEY in the engine's .env to post through Blotato." };
  try {
    const { accounts, problems } = await resolveAccounts();
    return {
      enabled: true,
      instagram: accounts.instagram ? describeAccount(accounts.instagram) : null,
      tiktok: accounts.tiktok ? describeAccount(accounts.tiktok) : null,
      tiktokPrivacy: env.tiktokPrivacy,
      problems,
    };
  } catch (e) {
    return { enabled: false, note: e instanceof Error ? e.message : String(e) };
  }
}
