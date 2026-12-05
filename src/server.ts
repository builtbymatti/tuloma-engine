import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { timingSafeEqual } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { ZodError } from "zod";
import { decksDir, env } from "./lib/env";
import { getSetting, getWords, log, setSetting } from "./lib/db";
import { startContentSync } from "./lib/content";
import { SpecError } from "./lib/decks/build";
import { createDeck, createReel, findWords, getDeck, listDecks, overview } from "./lib/engine";
import { closeBrowser } from "./lib/render/render";
import { BlotatoError } from "./lib/blotato";
import { postDeck, postingStatus, refreshPosts } from "./lib/publish";
import { createMcpServer } from "./mcp";

/**
 * Routes
 *   GET  /health                 open, for uptime checks
 *   GET  /files/:deck/:file      open, so Blotato and Discord can fetch media (ids are random)
 *   GET  /v1/overview            token
 *   GET  /v1/words?query=&lesson=
 *   POST /v1/decks               body: deck spec
 *   POST /v1/reels               body: reel spec
 *   GET  /v1/decks?limit=&type=
 *   GET  /v1/decks/:id
 *   POST /v1/decks/:id/post      body: { when, platforms?, tiktokPrivacy?, again? }
 *   GET  /v1/decks/:id/posts
 *   GET  /v1/posts               latest posts, refreshed from Blotato
 *   POST /mcp                    MCP over streamable HTTP, token
 */

const MAX_BODY = 1_000_000;
const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".mp4": "video/mp4", ".json": "application/json" };

function send(res: http.ServerResponse, status: number, body: unknown) {
  const text = JSON.stringify(body, null, 2);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(text);
}

function isLocal(req: http.IncomingMessage) {
  const a = req.socket.remoteAddress ?? "";
  return a === "127.0.0.1" || a === "::1" || a === "::ffff:127.0.0.1";
}

/** With a token set, every caller needs it. Without one, only this machine, and never through a public address. */
function authorized(req: http.IncomingMessage): { ok: true } | { ok: false; status: number; message: string } {
  if (env.token) {
    const given = Buffer.from((req.headers.authorization ?? "").replace(/^Bearer\s+/i, ""));
    const want = Buffer.from(env.token);
    return given.length === want.length && timingSafeEqual(given, want)
      ? { ok: true }
      : { ok: false, status: 401, message: "Send Authorization: Bearer <ENGINE_TOKEN>." };
  }
  if (env.publicBaseUrl) return { ok: false, status: 503, message: "PUBLIC_BASE_URL is set, so ENGINE_TOKEN is required. Set one and restart." };
  return isLocal(req) ? { ok: true } : { ok: false, status: 401, message: "Only local requests are accepted until ENGINE_TOKEN is set." };
}

async function readBody(req: http.IncomingMessage): Promise<unknown> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new SpecError("Request body is larger than 1 MB.");
    chunks.push(chunk as Buffer);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new SpecError("The body isn't valid JSON.");
  }
}

function serveFile(req: http.IncomingMessage, res: http.ServerResponse, deck: string, file: string) {
  const root = decksDir();
  const full = path.resolve(root, deck, file);
  const type = TYPES[path.extname(full)];
  if (!full.startsWith(root + path.sep) || !type || !fs.existsSync(full)) return send(res, 404, { error: "Not found." });
  const size = fs.statSync(full).size;
  const headers = { "content-type": type, "accept-ranges": "bytes", "cache-control": "public, max-age=31536000, immutable" };
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) { res.writeHead(416, { "content-range": `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": end - start + 1 });
    return fs.createReadStream(full, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, "content-length": size });
  fs.createReadStream(full).pipe(res);
}

async function handleMcp(req: http.IncomingMessage, res: http.ServerResponse) {
  if (req.method !== "POST") {
    res.writeHead(405, { allow: "POST" });
    return res.end();
  }
  // Stateless: a fresh server per request, so nothing leaks between callers and restarts lose nothing.
  const server = createMcpServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => { void transport.close(); void server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, await readBody(req));
}

async function route(req: http.IncomingMessage, res: http.ServerResponse) {
  const url = new URL(req.url ?? "/", "http://engine");
  const parts = url.pathname.split("/").filter(Boolean);

  if (url.pathname === "/health") {
    return send(res, 200, { ok: true, contentVersion: getSetting("content_version"), words: getWords().length });
  }
  if (parts[0] === "files" && parts.length === 3 && req.method === "GET") return serveFile(req, res, parts[1], parts[2]);

  if (parts[0] === "mcp" || parts[0] === "v1") {
    const auth = authorized(req);
    if (!auth.ok) return send(res, auth.status, { error: auth.message });
  }
  if (parts[0] === "mcp") return handleMcp(req, res);
  if (parts[0] !== "v1") return send(res, 404, { error: "Not found. See /v1/overview." });

  const [, resource, id, sub] = parts;
  if (req.method === "GET" && resource === "overview") return send(res, 200, { ...overview(), posting: await postingStatus() });
  if (req.method === "POST" && resource === "decks" && id && sub === "post") {
    return send(res, 201, await postDeck({ ...(await readBody(req) as object), id }));
  }
  if (req.method === "GET" && resource === "decks" && id && sub === "posts") return send(res, 200, await refreshPosts(id));
  if (req.method === "GET" && resource === "posts" && !id) return send(res, 200, await refreshPosts());
  if (req.method === "GET" && resource === "words") {
    return send(res, 200, findWords({ query: url.searchParams.get("query") ?? undefined, lesson: url.searchParams.get("lesson") ?? undefined, limit: Number(url.searchParams.get("limit")) || undefined }));
  }
  if (req.method === "POST" && resource === "decks" && !id) return send(res, 201, await createDeck(await readBody(req)));
  if (req.method === "POST" && resource === "reels" && !id) return send(res, 201, await createReel(await readBody(req)));
  if (req.method === "GET" && resource === "decks" && !id) {
    return send(res, 200, listDecks(Number(url.searchParams.get("limit")) || 20, url.searchParams.get("type") ?? undefined));
  }
  if (req.method === "GET" && resource === "decks" && id && !sub) {
    const deck = getDeck(id);
    return deck ? send(res, 200, deck) : send(res, 404, { error: `No deck ${id}.` });
  }
  return send(res, 404, { error: "Not found. See /v1/overview." });
}

const server = http.createServer((req, res) => {
  route(req, res).catch((e) => {
    if (res.headersSent) return res.end();
    if (e instanceof ZodError) return send(res, 400, { error: "Invalid spec.", issues: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) });
    if (e instanceof SpecError || e instanceof BlotatoError) return send(res, 400, { error: e.message });
    log("error", `${req.method} ${req.url}: ${e instanceof Error ? e.stack ?? e.message : e}`);
    send(res, 500, { error: e instanceof Error ? e.message : String(e) });
  });
});

startContentSync();

server.listen(env.port, env.host, () => {
  log("info", `Tuloma Engine on http://${env.host}:${env.port} (MCP at /mcp)${env.publicBaseUrl ? `, public at ${env.publicBaseUrl}` : ""}.`);
  if (!env.token) log("warn", "ENGINE_TOKEN is not set: only requests from this machine are accepted.");
});

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, async () => {
    server.close();
    await closeBrowser();
    process.exit(0);
  });
}
