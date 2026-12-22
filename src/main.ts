import "dotenv/config";

import { CliApp } from "./core/cli.js";
import { CliChat } from "./core/cli-chat.js";
import { Claude } from "./core/claude.js";
import { isMainModule } from "./core/is-main.js";
import { documentServerPath, resolveServerCommand } from "./core/server-command.js";
import { MCPClient } from "./mcp-client.js";

// Anthropic Config
const claudeModel = process.env.CLAUDE_MODEL ?? "";
const anthropicApiKey = process.env.ANTHROPIC_API_KEY ?? "";

async function main(): Promise<void> {
  if (!claudeModel) {
    throw new Error("Error: CLAUDE_MODEL cannot be empty. Update .env");
  }
  if (!anthropicApiKey) {
    throw new Error("Error: ANTHROPIC_API_KEY cannot be empty. Update .env");
  }

  const claudeService = new Claude(claudeModel);

  const serverScripts = process.argv.slice(2);
  const clients: Record<string, MCPClient> = {};
  // Connected clients, closed in reverse order on exit.
  const connected: MCPClient[] = [];

  try {
    const docServer = resolveServerCommand(documentServerPath());
    const docClient = new MCPClient(docServer.command, docServer.args);
    await docClient.connect();
    connected.push(docClient);
    clients["doc_client"] = docClient;

    for (const [i, serverScript] of serverScripts.entries()) {
      const clientId = `client_${i}_${serverScript}`;
      const { command, args } = resolveServerCommand(serverScript);
      const client = new MCPClient(command, args);
      await client.connect();
      connected.push(client);
      clients[clientId] = client;
    }

    const chat = new CliChat(docClient, clients, claudeService);

    const cli = new CliApp(chat);
    await cli.initialize();
    await cli.run();
  } finally {
    for (const client of connected.reverse()) {
      await client.cleanup().catch(() => {});
    }
  }
}

if (isMainModule(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
