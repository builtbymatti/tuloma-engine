import path from "node:path";

export const env = {
  port: Number(process.env.PORT || 3100),
  /** Host to bind. 127.0.0.1 keeps the engine local; set 0.0.0.0 when a tunnel or another machine must reach it. */
  host: process.env.HOST || "127.0.0.1",
  dataDir: path.resolve(process.env.DATA_DIR || path.join(process.cwd(), "data")),
  /** The address the outside world (Blotato, Discord, Instagram) reaches the engine at. Used in every media URL. */
  publicBaseUrl: (process.env.PUBLIC_BASE_URL || "").replace(/\/+$/, ""),
  /** Bearer token for the API and MCP. Without one, only requests from this machine are accepted. */
  token: process.env.ENGINE_TOKEN || "",
  /** The same manifest the app reads, so decks always use the app's words, art and audio. */
  contentManifestUrl: process.env.CONTENT_MANIFEST_URL || "https://pub-2863d43846d749749c38e6b3145de5a8.r2.dev/packs/manifest.json",
  ffmpegPath: process.env.FFMPEG_PATH || "",

  /* Posting through Blotato. Optional: without a key the engine only makes decks. */
  blotatoKey: process.env.BLOTATO_API_KEY || "",
  blotatoBaseUrl: (process.env.BLOTATO_BASE_URL || "https://backend.blotato.com").replace(/\/+$/, ""),
  /** Only needed when Blotato has more than one account per platform connected. */
  instagramAccountId: process.env.BLOTATO_INSTAGRAM_ACCOUNT_ID || "",
  tiktokAccountId: process.env.BLOTATO_TIKTOK_ACCOUNT_ID || "",
  tiktokPrivacy: (process.env.TIKTOK_PRIVACY || "PUBLIC_TO_EVERYONE") as TikTokPrivacy,
  /** TikTok adds a fitting sound to photo carousels, which helps them travel. */
  tiktokAutoMusic: flag(process.env.TIKTOK_AUTO_MUSIC, true),
  tiktokAiLabel: flag(process.env.TIKTOK_AI_LABEL, false),
  tiktokYourBrand: flag(process.env.TIKTOK_YOUR_BRAND, false),
};

export const TIKTOK_PRIVACY = ["PUBLIC_TO_EVERYONE", "SELF_ONLY", "MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR"] as const;
export type TikTokPrivacy = (typeof TIKTOK_PRIVACY)[number];

function flag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === "") return fallback;
  return /^(1|true|yes|on)$/i.test(value.trim());
}

export const contentDir = () => path.join(env.dataDir, "content");
/** Illustrations live in the app's shared pack. */
export const assetsDir = () => path.join(contentDir(), "shared");
export const decksDir = () => path.join(env.dataDir, "decks");
/** Tuloma's fonts and otter, kept in the repo so rendering never depends on the website. */
export const brandDir = () => path.join(process.cwd(), "assets", "brand");

/** Public URL for a file inside a deck's folder; falls back to a local URL when no public address is set. */
export function fileUrl(deckId: string, file: string): string {
  const base = env.publicBaseUrl || `http://127.0.0.1:${env.port}`;
  return `${base}/files/${deckId}/${file}`;
}
