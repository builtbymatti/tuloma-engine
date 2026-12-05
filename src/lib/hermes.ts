import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isMap, parseDocument } from "yaml";
import { env } from "./env";

/**
 * Connects Hermes (Nous Research's agent) on this machine to the engine:
 * the MCP server entry in ~/.hermes/config.yaml, the token in ~/.hermes/.env,
 * and the tuloma-content skill in ~/.hermes/skills.
 * Docs: hermes-agent.nousresearch.com/docs/user-guide/features/mcp and .../features/skills
 */

export const HERMES_SERVER = "tuloma";
export const TOKEN_VAR = "TULOMA_ENGINE_TOKEN";
const SKILL_SRC = () => path.join(process.cwd(), "hermes", "skills", "tuloma-content");
const SKILL_DEST = (home: string) => path.join(home, "skills", "marketing", "tuloma-content");

export const hermesHome = () => process.env.HERMES_HOME || path.join(os.homedir(), ".hermes");
export const localMcpUrl = () => `http://127.0.0.1:${env.port}/mcp`;

/** How Hermes reaches the engine: over HTTP to the background service, or by starting it itself over stdio. */
export type Link = { url: string } | { stdio: true };

/** The launcher Hermes runs in stdio mode: it changes into the repo and starts the engine with the right Node. */
export const stdioLauncher = () => path.join(process.cwd(), "bin", "tuloma-mcp");

export function serverEntry(link: Link) {
  if ("stdio" in link) return { command: stdioLauncher(), args: [] as string[], timeout: 300, connect_timeout: 120 };
  return { url: link.url, headers: { Authorization: `Bearer \${${TOKEN_VAR}}` }, timeout: 300, connect_timeout: 30 };
}

/** The block to paste into config.yaml on another machine. */
export function configSnippet(url: string): string {
  return [
    "mcp_servers:",
    `  ${HERMES_SERVER}:`,
    `    url: "${url}"`,
    "    headers:",
    `      Authorization: "Bearer \${${TOKEN_VAR}}"`,
    "    timeout: 300",
    "    connect_timeout: 30",
  ].join("\n");
}

function upsertEnv(file: string, key: string, value: string) {
  const lines = (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "").replace(/\n+$/, "").split("\n").filter((l, i, a) => l || i < a.length - 1);
  const i = lines.findIndex((l) => l.startsWith(`${key}=`));
  if (i >= 0) lines[i] = `${key}=${value}`;
  else lines.push(`${key}=${value}`);
  fs.writeFileSync(file, lines.join("\n") + "\n", { mode: 0o600 });
}

export interface HermesState { home: string; installed: boolean; configured: boolean; tokenMatches: boolean; skill: boolean; url?: string; command?: string }

export function hermesState(): HermesState {
  const home = hermesHome();
  const state: HermesState = { home, installed: fs.existsSync(home), configured: false, tokenMatches: false, skill: fs.existsSync(path.join(SKILL_DEST(home), "SKILL.md")) };
  const cfg = path.join(home, "config.yaml");
  if (fs.existsSync(cfg)) {
    const doc = parseDocument(fs.readFileSync(cfg, "utf8"));
    const url = doc.getIn(["mcp_servers", HERMES_SERVER, "url"]);
    const command = doc.getIn(["mcp_servers", HERMES_SERVER, "command"]);
    if (typeof url === "string") { state.configured = true; state.url = url; }
    if (typeof command === "string") { state.configured = true; state.command = command; }
  }
  const envFile = path.join(home, ".env");
  if (fs.existsSync(envFile) && env.token) {
    state.tokenMatches = fs.readFileSync(envFile, "utf8").split("\n").some((l) => l.trim() === `${TOKEN_VAR}=${env.token}`);
  }
  return state;
}

/** Writes the MCP entry, the token and the skill. Backs config.yaml up first. Returns what it did. */
export function connectHermes(link: Link = { url: localMcpUrl() }): string[] {
  const stdio = "stdio" in link;
  if (!stdio && !env.token) throw new Error("ENGINE_TOKEN isn't set in the engine's .env. Run ./setup.sh first.");
  const home = hermesHome();
  if (!fs.existsSync(home)) throw new Error(`Hermes isn't installed for this user (${home} doesn't exist).`);
  const done: string[] = [];

  const cfg = path.join(home, "config.yaml");
  const text = fs.existsSync(cfg) ? fs.readFileSync(cfg, "utf8") : "";
  const doc = parseDocument(text);
  if (doc.errors.length) throw new Error(`${cfg} isn't valid YAML (${doc.errors[0].message}); fix it or add the server by hand.`);
  if (text) {
    const backup = `${cfg}.bak-${new Date().toISOString().replace(/[:.]/g, "-")}`;
    fs.copyFileSync(cfg, backup);
    done.push(`Backed up config.yaml to ${backup}`);
  }
  doc.setIn(["mcp_servers", HERMES_SERVER], doc.createNode(serverEntry(link)));
  // An empty "mcp_servers: {}" would otherwise keep the inline style for everything added under it.
  const servers = doc.getIn(["mcp_servers"], true);
  if (isMap(servers)) servers.flow = false;
  fs.writeFileSync(cfg, doc.toString());
  done.push(`Added mcp_servers.${HERMES_SERVER} (${stdio ? `Hermes starts ${stdioLauncher()}` : link.url}) to ${cfg}`);

  if (!stdio) {
    upsertEnv(path.join(home, ".env"), TOKEN_VAR, env.token);
    done.push(`Saved ${TOKEN_VAR} in ${path.join(home, ".env")}`);
  }

  const dest = SKILL_DEST(home);
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(SKILL_SRC(), dest, { recursive: true });
  done.push(`Installed the tuloma-content skill in ${dest}`);
  return done;
}

/** A Blotato key Hermes already has (its .env), so setup doesn't have to ask for it again. */
export function hermesBlotatoKey(): string | null {
  const file = path.join(hermesHome(), ".env");
  if (!fs.existsSync(file)) return null;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*(?:export\s+)?BLOTATO_API_KEY\s*=\s*(.*)$/);
    if (m) {
      const v = m[1].trim().replace(/^(['"])(.*)\1$/, "$2");
      if (v) return v;
    }
  }
  return null;
}
