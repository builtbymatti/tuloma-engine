import fs from "node:fs";
import path from "node:path";
import { env } from "./env";
import { db } from "./db";

/**
 * Blotato's REST API (https://help.blotato.com/rest-api-reference).
 *
 * The engine uploads its own files through Blotato's presigned uploads, so the
 * machine never has to be reachable from the internet.
 */

export class BlotatoError extends Error {}

export interface Account { id: string; platform: string; fullname?: string; username?: string }
export type Platform = "instagram" | "tiktok";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call<T>(method: "GET" | "POST", route: string, body?: unknown): Promise<T> {
  if (!env.blotatoKey) throw new BlotatoError("Posting isn't set up: put BLOTATO_API_KEY in the engine's .env (Blotato → Settings → API) and restart.");
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(env.blotatoBaseUrl + route, {
      method,
      headers: { "blotato-api-key": env.blotatoKey, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(60_000),
    });
    const text = await res.text();
    let data: unknown = text;
    try { data = JSON.parse(text); } catch { /* keep the text */ }
    // 429 says how long to wait ("retry in 49 seconds"). Wait once or twice, then give up.
    if (res.status === 429 && attempt < 2) {
      const secs = Number(/(\d+)\s*second/.exec(text)?.[1] ?? 30);
      await sleep(Math.min(secs, 65) * 1000);
      continue;
    }
    if (!res.ok) {
      const msg = typeof data === "object" && data && "message" in data ? String((data as { message: unknown }).message) : text.slice(0, 300);
      if (res.status === 401 || res.status === 403) throw new BlotatoError(`Blotato refused the API key (${res.status}). Check BLOTATO_API_KEY; the API needs a paid Blotato plan.`);
      throw new BlotatoError(`Blotato ${method} ${route} answered ${res.status}: ${msg}`);
    }
    return data as T;
  }
}

/* Accounts */

let accountCache: { at: number; items: Account[] } | null = null;

export async function listAccounts(): Promise<Account[]> {
  if (accountCache && Date.now() - accountCache.at < 10 * 60_000) return accountCache.items;
  const r = await call<{ items: Account[] }>("GET", "/v2/users/me/accounts");
  accountCache = { at: Date.now(), items: r.items ?? [] };
  return accountCache.items;
}

const label = (a: Account) => `${a.id} (${a.username ? "@" + a.username : a.fullname ?? a.platform})`;

/** Which Blotato account each platform posts to: the one set in .env, or the only one connected. */
export async function resolveAccounts(): Promise<{ accounts: Partial<Record<Platform, Account>>; problems: string[] }> {
  const all = await listAccounts();
  const accounts: Partial<Record<Platform, Account>> = {};
  const problems: string[] = [];
  const wanted: Record<Platform, { id: string; envName: string; name: string }> = {
    instagram: { id: env.instagramAccountId, envName: "BLOTATO_INSTAGRAM_ACCOUNT_ID", name: "Instagram" },
    tiktok: { id: env.tiktokAccountId, envName: "BLOTATO_TIKTOK_ACCOUNT_ID", name: "TikTok" },
  };
  for (const [platform, w] of Object.entries(wanted) as [Platform, (typeof wanted)[Platform]][]) {
    const mine = all.filter((a) => a.platform === platform);
    if (w.id) {
      const hit = mine.find((a) => a.id === w.id);
      if (hit) accounts[platform] = hit;
      else problems.push(`${w.envName}=${w.id} isn't one of the ${w.name} accounts connected in Blotato${mine.length ? `: ${mine.map(label).join(", ")}` : ""}.`);
    } else if (mine.length === 1) {
      accounts[platform] = mine[0];
    } else if (mine.length > 1) {
      problems.push(`Several ${w.name} accounts are connected in Blotato: ${mine.map(label).join(", ")}. Set ${w.envName} to the one Tuloma posts to.`);
    } else {
      problems.push(`No ${w.name} account is connected in Blotato yet. Connect it at my.blotato.com.`);
    }
  }
  return { accounts, problems };
}

export const describeAccount = label;

/* Media: presigned upload, cached per file so a re-post doesn't upload again. */

const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".mp4": "video/mp4" };
const MEDIA_TTL = 7 * 24 * 3600_000;

export async function uploadFile(file: string): Promise<string> {
  const stat = fs.statSync(file);
  const cached = db().prepare("select url, size, uploaded_at from blotato_media where path = ?").get(file) as
    { url: string; size: number; uploaded_at: string } | undefined;
  if (cached && cached.size === stat.size && Date.now() - new Date(cached.uploaded_at).getTime() < MEDIA_TTL) return cached.url;

  const filename = `tuloma-${path.basename(path.dirname(file))}-${path.basename(file)}`;
  const { presignedUrl, publicUrl } = await call<{ presignedUrl: string; publicUrl: string }>("POST", "/v2/media/uploads", { filename });
  const put = await fetch(presignedUrl, {
    method: "PUT",
    headers: { "content-type": TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream" },
    body: fs.readFileSync(file),
    signal: AbortSignal.timeout(180_000),
  });
  if (!put.ok) throw new BlotatoError(`Uploading ${path.basename(file)} to Blotato failed (${put.status}).`);
  db().prepare(`insert into blotato_media (path, url, size, uploaded_at) values (?, ?, ?, ?)
    on conflict(path) do update set url = excluded.url, size = excluded.size, uploaded_at = excluded.uploaded_at`)
    .run(file, publicUrl, stat.size, new Date().toISOString());
  return publicUrl;
}

/* Posts */

export interface PostBody {
  post: {
    accountId: string;
    content: { text: string; mediaUrls: string[]; platform: Platform };
    target: Record<string, unknown> & { targetType: Platform };
  };
  scheduledTime?: string;
  useNextFreeSlot?: boolean;
}

export function createPost(body: PostBody) {
  return call<{ postSubmissionId: string; scheduledTime?: string }>("POST", "/v2/posts", body);
}

export type PostStatus = "in-progress" | "scheduled" | "published" | "failed";

export function getPostStatus(submissionId: string) {
  return call<{ postSubmissionId: string; status: PostStatus; scheduledTime?: string; publicUrl?: string; errorMessage?: string }>(
    "GET", `/v2/posts/${encodeURIComponent(submissionId)}`);
}
