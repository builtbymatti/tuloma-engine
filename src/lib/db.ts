import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { env } from "./env";
import type { Theme, Word } from "./types";

const g = globalThis as unknown as { __engineDb?: Database.Database };

export function db(): Database.Database {
  if (g.__engineDb) return g.__engineDb;
  fs.mkdirSync(env.dataDir, { recursive: true });
  const d = new Database(path.join(env.dataDir, "studio.db"));
  d.pragma("journal_mode = WAL");
  d.pragma("busy_timeout = 5000");
  d.exec(`
    create table if not exists settings (key text primary key, value text not null);
    create table if not exists themes (id text primary key, sort integer not null, names text not null);
    create table if not exists words (
      id text primary key, theme text not null, sort integer not null,
      image text not null, words text not null, pinyin text not null default '', audio text not null default '{}'
    );
    create table if not exists decks (
      id text primary key, type text not null, target text not null, home text not null, audience text not null,
      spec text not null, result text not null, created_at text not null
    );
    create index if not exists decks_created on decks(created_at);
    create table if not exists deck_posts (
      submission_id text primary key, deck_id text not null, platform text not null, account_id text not null,
      requested text not null, scheduled_time text, status text not null, public_url text, error text,
      created_at text not null, updated_at text not null
    );
    create index if not exists deck_posts_deck on deck_posts(deck_id);
    create table if not exists blotato_media (path text primary key, url text not null, size integer not null, uploaded_at text not null);
    create table if not exists events (
      id integer primary key autoincrement, at text not null, level text not null, message text not null
    );
  `);
  const cols = (d.prepare("pragma table_info(words)").all() as { name: string }[]).map((c) => c.name);
  if (!cols.includes("audio")) d.exec("alter table words add column audio text not null default '{}'");
  g.__engineDb = d;
  return d;
}

/* Settings */

export function getSetting(key: string): string | null {
  const row = db().prepare("select value from settings where key = ?").get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setSetting(key: string, value: string) {
  db().prepare("insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value").run(key, value);
}

/* Word bank */

export function getThemes(): Theme[] {
  return (db().prepare("select * from themes order by sort").all() as { id: string; sort: number; names: string }[])
    .map((r) => ({ id: r.id, sort: r.sort, names: JSON.parse(r.names) }));
}

export function getWords(): Word[] {
  return (db().prepare("select * from words order by theme, sort").all() as {
    id: string; theme: string; sort: number; image: string; words: string; audio: string; pinyin: string;
  }[]).map((r) => ({ ...r, words: JSON.parse(r.words), audio: JSON.parse(r.audio || "{}") }));
}

export function replaceWordBank(themes: Theme[], words: Word[]) {
  const d = db();
  d.transaction(() => {
    d.prepare("delete from themes").run();
    d.prepare("delete from words").run();
    const ti = d.prepare("insert into themes (id, sort, names) values (?, ?, ?)");
    for (const t of themes) ti.run(t.id, t.sort, JSON.stringify(t.names));
    const wi = d.prepare("insert into words (id, theme, sort, image, words, audio, pinyin) values (?, ?, ?, ?, ?, ?, ?)");
    for (const w of words) wi.run(w.id, w.theme, w.sort, w.image, JSON.stringify(w.words), JSON.stringify(w.audio ?? {}), w.pinyin || "");
  })();
}

/* Deck registry */

export interface DeckRow<R = unknown> {
  id: string; type: string; target: string; home: string; audience: string; spec: unknown; result: R; createdAt: string;
}

export function saveDeck(row: DeckRow) {
  db().prepare(`insert into decks (id, type, target, home, audience, spec, result, created_at)
    values (?, ?, ?, ?, ?, ?, ?, ?)`).run(row.id, row.type, row.target, row.home, row.audience,
    JSON.stringify(row.spec), JSON.stringify(row.result), row.createdAt);
}

function toDeck<R>(r: Record<string, string>): DeckRow<R> {
  return { id: r.id, type: r.type, target: r.target, home: r.home, audience: r.audience,
    spec: JSON.parse(r.spec), result: JSON.parse(r.result), createdAt: r.created_at };
}

export function getDeck<R>(id: string): DeckRow<R> | null {
  const r = db().prepare("select * from decks where id = ?").get(id) as Record<string, string> | undefined;
  return r ? toDeck<R>(r) : null;
}

export function listDecks<R>(limit = 20, type?: string): DeckRow<R>[] {
  const rows = (type
    ? db().prepare("select * from decks where type = ? order by created_at desc limit ?").all(type, limit)
    : db().prepare("select * from decks order by created_at desc limit ?").all(limit)) as Record<string, string>[];
  return rows.map((r) => toDeck<R>(r));
}

/** Decks in an audience language that were posted or scheduled (failed posts don't count), newest first. */
export function postedDeckResults<R>(audience: string, limit = 300): { id: string; type: string; createdAt: string; result: R }[] {
  const rows = db().prepare(`select d.id, d.type, d.created_at, d.result from decks d
    where d.audience = ? and exists (select 1 from deck_posts p where p.deck_id = d.id and p.status != 'failed')
    order by d.created_at desc limit ?`).all(audience, limit) as { id: string; type: string; created_at: string; result: string }[];
  return rows.map((r) => ({ id: r.id, type: r.type, createdAt: r.created_at, result: JSON.parse(r.result) as R }));
}

/** How often each lesson was already used for a language pair, so automatic picks rotate. */
export function lessonUse(target: string, home: string): Map<string, number> {
  const rows = db().prepare("select spec from decks where target = ? and home = ?").all(target, home) as { spec: string }[];
  const uses = new Map<string, number>();
  for (const r of rows) {
    const lesson = (JSON.parse(r.spec) as { lesson?: string }).lesson;
    if (lesson) uses.set(lesson, (uses.get(lesson) ?? 0) + 1);
  }
  return uses;
}

/* Posts made through Blotato */

export interface PostRow {
  submissionId: string; deckId: string; platform: string; accountId: string; requested: string;
  scheduledTime: string | null; status: string; publicUrl: string | null; error: string | null; createdAt: string; updatedAt: string;
}

const toPost = (r: Record<string, string | null>): PostRow => ({
  submissionId: r.submission_id!, deckId: r.deck_id!, platform: r.platform!, accountId: r.account_id!, requested: r.requested!,
  scheduledTime: r.scheduled_time, status: r.status!, publicUrl: r.public_url, error: r.error, createdAt: r.created_at!, updatedAt: r.updated_at!,
});

export function savePost(p: PostRow) {
  db().prepare(`insert into deck_posts (submission_id, deck_id, platform, account_id, requested, scheduled_time, status, public_url, error, created_at, updated_at)
    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    on conflict(submission_id) do update set status = excluded.status, scheduled_time = excluded.scheduled_time,
      public_url = excluded.public_url, error = excluded.error, updated_at = excluded.updated_at`)
    .run(p.submissionId, p.deckId, p.platform, p.accountId, p.requested, p.scheduledTime, p.status, p.publicUrl, p.error, p.createdAt, p.updatedAt);
}

export function postsFor(deckId: string): PostRow[] {
  return (db().prepare("select * from deck_posts where deck_id = ? order by created_at").all(deckId) as Record<string, string | null>[]).map(toPost);
}

export function recentPosts(limit = 30): PostRow[] {
  return (db().prepare("select * from deck_posts order by created_at desc limit ?").all(limit) as Record<string, string | null>[]).map(toPost);
}

/* Log */

export function log(level: "info" | "warn" | "error", message: string) {
  db().prepare("insert into events (at, level, message) values (?, ?, ?)").run(new Date().toISOString(), level, message);
  db().prepare("delete from events where id not in (select id from events order by id desc limit 500)").run();
  // Always stderr: in stdio mode stdout belongs to the MCP protocol.
  process.stderr.write(`[${new Date().toISOString()}] ${level}: ${message}\n`);
}
