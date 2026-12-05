import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createMcpServer } from "./mcp";
import { closeBrowser } from "./lib/render/render";
import { startContentSync } from "./lib/content";

/**
 * The same tools over stdio, for an MCP client on this machine that starts the
 * engine itself (Hermes with a command entry, Claude Code, Claude Desktop).
 * Used when the machine has no service manager; posting works the same, since
 * the engine uploads to Blotato itself.
 */
const server = createMcpServer();
await server.connect(new StdioServerTransport());
startContentSync();

async function shutdown() {
  await closeBrowser();
  process.exit(0);
}
for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => void shutdown());
// When Hermes goes away it closes our stdin; Chromium would otherwise keep this process alive.
process.stdin.on("end", () => void shutdown());
process.stdin.on("close", () => void shutdown());
