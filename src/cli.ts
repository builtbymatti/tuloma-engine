import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { syncContent } from "./lib/content";
import { env } from "./lib/env";
import { getSetting, getWords } from "./lib/db";
import { createDeck, createReel, listDecks } from "./lib/engine";
import { buildDeck } from "./lib/decks/build";
import { closeBrowser, renderDeck } from "./lib/render/render";
import { ffmpegBin } from "./lib/render/video";
import { describeAccount, listAccounts, resolveAccounts } from "./lib/blotato";
import { postDeck, refreshPosts } from "./lib/publish";
import { execFileSync } from "node:child_process";
import { configSnippet, connectHermes, hermesBlotatoKey, hermesHome, hermesState, localMcpUrl, TOKEN_VAR } from "./lib/hermes";

const linux = process.platform === "linux";
const logsHint = linux
  ? `journalctl ${process.getuid?.() === 0 ? "" : "--user "}-u tuloma-engine -n 50`
  : "see ~/Library/Logs/tuloma-engine.log";

/**
 * npm run engine -- doctor           checks everything, says what to fix
 * npm run engine -- sync             check the app's content now
 * npm run engine -- deck '{"type":"reference","target":"de","home":"sv"}'
 * npm run engine -- reel '{"target":"es","home":"en","list":"bedtime"}'
 * npm run engine -- demo             one deck of every type, for a look
 * npm run engine -- list
 * npm run engine -- accounts         Blotato accounts and which ones the engine posts to
 * npm run engine -- post <deck> '{"when":"now","platforms":["tiktok"],"tiktokPrivacy":"SELF_ONLY"}'
 * npm run engine -- posts [deck]
 * npm run engine -- connect-hermes [--print] [--url <mcp url>] [--stdio]
 * npm run engine -- blotato-key-from-hermes   copies BLOTATO_API_KEY from ~/.hermes/.env into .env
 * npm run engine -- env-set KEY      reads the value from stdin and writes it to .env
 */

const ok = (msg: string) => console.log(`  ok    ${msg}`);
const bad = (msg: string, fix?: string) => { console.log(`  !!    ${msg}`); if (fix) console.log(`        fix: ${fix}`); problems++; };
let problems = 0;

function setEnv(key: string, value: string) {
  if (!/^[A-Z][A-Z0-9_]*$/.test(key)) throw new Error(`Not a setting name: ${key}`);
  if (/[\r\n]/.test(value)) throw new Error("The value can't contain line breaks.");
  const file = path.join(process.cwd(), ".env");
  const lines = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\n+$/, "").split("\n") : [];
  const i = lines.findIndex((l) => l.startsWith(`${key}=`));
  if (i >= 0) lines[i] = `${key}=${value}`;
  else lines.push(`${key}=${value}`);
  fs.writeFileSync(file, lines.join("\n") + "\n", { mode: 0o600 });
}

async function doctor() {
  console.log("\nTuloma Engine check\n");
  const [major] = process.versions.node.split(".").map(Number);
  major >= 22 ? ok(`Node ${process.versions.node}`) : bad(`Node ${process.versions.node} is too old`, "./setup.sh installs Node 22 next to the engine");
  const h = hermesState();
  const stdio = !!h.command;
  if (!stdio) env.token ? ok("ENGINE_TOKEN is set") : bad("ENGINE_TOKEN is empty", "./setup.sh creates one");

  const words = getWords().length;
  words ? ok(`App content ${getSetting("content_version")}: ${words} words`) : bad("No app content yet (the service downloads it on start)", "wait a minute, or: npm run engine -- sync");

  if (!words) console.log("  --    Rendering check skipped until the content is there");
  else try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tuloma-check-"));
    const t = Date.now();
    await renderDeck(buildDeck({ type: "manifesto", target: "de", home: "en" }), ["instagram"], dir, "check");
    ok(`Rendering works (${Date.now() - t} ms)`);
    fs.rmSync(dir, { recursive: true, force: true });
  } catch (e) {
    bad(`Rendering failed: ${e instanceof Error ? e.message : e}`,
      linux ? "./setup.sh (installs Chromium and, as root, its libraries)" : "npm run install-browser");
  }
  if (linux) {
    const has = (lang: string) => { try { return execFileSync("fc-list", [`:lang=${lang}`], { encoding: "utf8" }).trim().length > 0; } catch { return false; } };
    const missing = ["zh", "ar"].filter((l) => !has(l));
    missing.length
      ? bad(`No ${missing.map((l) => (l === "zh" ? "Chinese" : "Arabic")).join(" or ")} font: those slides would show boxes`, "sudo apt-get install -y fonts-noto-core fonts-noto-cjk")
      : ok("Fonts for Chinese and Arabic");
  }
  try { fs.accessSync(ffmpegBin(), fs.constants.X_OK); ok("ffmpeg for reels"); } catch { bad("ffmpeg not found, reels won't render", "npm ci, or set FFMPEG_PATH"); }

  if (stdio) ok("Hermes starts the engine itself when it needs it (no background service)");
  else try {
    const r = await fetch(`http://127.0.0.1:${env.port}/health`, { signal: AbortSignal.timeout(3000) });
    r.ok ? ok(`Service answers on port ${env.port}`) : bad(`Service answered ${r.status}`, logsHint);
  } catch {
    bad(`Nothing answers on port ${env.port}`, `./setup.sh installs the background service (${logsHint})`);
  }

  if (!env.blotatoKey) {
    bad("Posting is off: BLOTATO_API_KEY is empty", "./setup.sh asks for it (Blotato → Settings → API)");
  } else {
    try {
      const { accounts, problems: p } = await resolveAccounts();
      for (const platform of ["instagram", "tiktok"] as const) {
        const a = accounts[platform];
        if (a) ok(`${platform === "tiktok" ? "TikTok" : "Instagram"} posts go to ${describeAccount(a)}`);
      }
      for (const msg of p) bad(msg);
    } catch (e) {
      bad(e instanceof Error ? e.message : String(e));
    }
  }

  if (!h.installed) {
    console.log(`  --    Hermes isn't on this machine (${h.home}). On the Hermes machine, see: npm run engine -- connect-hermes --print`);
  } else {
    h.configured ? ok(`Hermes has the engine as MCP server (${h.url ?? h.command})`) : bad("Hermes doesn't know the engine yet", "npm run engine -- connect-hermes");
    if (h.configured && !stdio) h.tokenMatches ? ok("Hermes has the current token") : bad(`${TOKEN_VAR} in ~/.hermes/.env is missing or old`, "npm run engine -- connect-hermes");
    h.skill ? ok("Hermes has the tuloma-content skill") : bad("The tuloma-content skill isn't installed", "npm run engine -- connect-hermes");
  }
  console.log(problems ? `\n${problems} thing${problems > 1 ? "s" : ""} to fix.\n` : "\nAll good.\n");
}

function printHermes(url: string) {
  console.log(`
Hermes on another machine: three steps there.

1. In ~/.hermes/.env:
${TOKEN_VAR}=${env.token || "<ENGINE_TOKEN from the engine's .env>"}

2. In ~/.hermes/config.yaml (merge into an existing mcp_servers block):
${configSnippet(url)}

3. Copy the skill folder hermes/skills/tuloma-content from this repo to
   ~/.hermes/skills/marketing/tuloma-content, then in Discord run /reload mcp.

The engine must be reachable from there: set HOST=0.0.0.0 in the engine's .env
and use this machine's Tailscale or LAN address in the url above.`);
}

const commands: Record<string, (args: string[]) => Promise<unknown>> = {
  doctor,
  sync: async () => console.log(await syncContent()),
  deck: async ([arg]) => console.log(JSON.stringify(await createDeck(JSON.parse(arg ?? "{}")), null, 2)),
  reel: async ([arg]) => console.log(JSON.stringify(await createReel(JSON.parse(arg ?? "{}")), null, 2)),
  list: async () => console.log(listDecks(30)),
  demo: async () => {
    const specs = [
      { type: "reference", target: "de", home: "sv", list: "first_words", hints: { ani_cat: "KAT-se", fod_water: "VAS-ser", wnt_more: "mehr", wnt_no: "nain", ani_dog: "hunt" } },
      { type: "callout", target: "de", home: "ar", school: "Kita", city: "Berlin" },
      { type: "story", target: "sv", home: "en" },
      { type: "manifesto", target: "es", home: "en" },
      { type: "reference", target: "zh", home: "en", list: "bedtime", hookVariant: "butcher" },
    ];
    for (const s of specs) {
      const t = Date.now();
      const r = await createDeck(s);
      console.log(`${r.type.padEnd(10)} ${r.id}  ${r.slides} slides  ${Date.now() - t}ms  ${r.files.sheet}`);
    }
    const t = Date.now();
    const reel = await createReel({ target: "fr", home: "en", list: "first_words" });
    console.log(`reel       ${reel.id}  ${reel.slides} slides  ${Date.now() - t}ms  ${reel.files.video}`);
  },
  accounts: async () => {
    const all = await listAccounts();
    console.log(all.length ? all.map((a) => `  ${a.platform.padEnd(10)} ${describeAccount(a)}`).join("\n") : "  No accounts connected in Blotato.");
    const { accounts, problems: p } = await resolveAccounts();
    console.log(`\nInstagram posts go to: ${accounts.instagram ? describeAccount(accounts.instagram) : "-"}`);
    console.log(`TikTok posts go to:    ${accounts.tiktok ? describeAccount(accounts.tiktok) : "-"}`);
    for (const msg of p) console.log(`!! ${msg}`);
  },
  post: async ([id, arg]) => console.log(JSON.stringify(await postDeck({ ...JSON.parse(arg ?? '{"when":"now"}'), id }), null, 2)),
  posts: async ([id]) => console.log(JSON.stringify(await refreshPosts(id), null, 2)),
  "connect-hermes": async (args) => {
    const u = args.indexOf("--url");
    const url = u >= 0 ? args[u + 1] : localMcpUrl();
    if (args.includes("--print") || !fs.existsSync(hermesHome())) {
      if (!args.includes("--print")) console.log(`Hermes isn't installed for this user on this machine (${hermesHome()}).`);
      return printHermes(url);
    }
    for (const line of connectHermes(args.includes("--stdio") ? { stdio: true } : { url })) console.log(`  ${line}`);
    console.log("\nIn Discord, run /reload mcp (or start a new session) so Hermes picks it up.");
  },
  "blotato-key-from-hermes": async () => {
    const key = hermesBlotatoKey();
    if (!key) throw new Error(`No BLOTATO_API_KEY in ${path.join(hermesHome(), ".env")}.`);
    setEnv("BLOTATO_API_KEY", key);
    console.log(`Took BLOTATO_API_KEY from ${path.join(hermesHome(), ".env")}.`);
  },
  "env-set": async ([key]) => {
    const value = fs.readFileSync(0, "utf8").trim();
    setEnv(key, value);
    console.log(`Saved ${key} in .env.`);
  },
};

const [cmd, ...args] = process.argv.slice(2);
if (!cmd || !commands[cmd]) {
  console.log(`Usage: npm run engine -- <${Object.keys(commands).join(" | ")}>`);
  process.exit(1);
}
commands[cmd](args).then(
  async () => { await closeBrowser(); process.exit(problems && cmd === "doctor" ? 1 : 0); },
  async (e) => { console.error(e instanceof Error ? e.message : e); await closeBrowser(); process.exit(1); },
);
