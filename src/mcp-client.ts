import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type {
  CallToolResult,
  Prompt,
  PromptMessage,
  Tool,
} from "@modelcontextprotocol/sdk/types.js";

import { isMainModule } from "./core/is-main.js";
import {
  documentServerPath,
  resolveServerCommand,
} from "./core/server-command.js";

export class MCPClient {
  private readonly command: string;
  private readonly args: string[];
  private readonly env: Record<string, string> | undefined;
  private client: Client | null = null;

  constructor(command: string, args: string[], env?: Record<string, string>) {
    this.command = command;
    this.args = args;
    this.env = env;
  }

  async connect(): Promise<void> {
    const transport = new StdioClientTransport({
      command: this.command,
      args: this.args,
      env: this.env,
    });
    const client = new Client({ name: "mcp-chat", version: "0.1.0" });
    // connect() also performs the MCP initialize handshake.
    await client.connect(transport);
    this.client = client;
  }

  session(): Client {
    if (this.client === null) {
      throw new Error("Client session not initialized. Call connect() first.");
    }
    return this.client;
  }

  async listTools(): Promise<Tool[]> {
    // TODO: Return a list of tools defined by the MCP server
    const result = await this.session().listTools();
    return result.tools;
  }

  async callTool(
    toolName: string,
    toolInput: Record<string, unknown>,
  ): Promise<CallToolResult | null> {
    // TODO: Call a particular tool and return the result

    const result = await this.session().callTool({
      name: toolName,
      arguments: toolInput,
    });

    // Old protocol versions answer with { toolResult } instead of { content }.
    return "content" in result ? (result as CallToolResult) : null;
  }

  async listPrompts(): Promise<Prompt[]> {
    // TODO: Return a list of prompts defined by the MCP server
    return [];
  }

  async getPrompt(
    promptName: string,
    args: Record<string, string>,
  ): Promise<PromptMessage[]> {
    // TODO: Get a particular prompt defined by the MCP server
    void promptName;
    void args;
    return [];
  }

  async readResource(uri: string): Promise<unknown> {
    // TODO: Read a resource, parse the contents and return it
    void uri;
    return [];
  }

  async cleanup(): Promise<void> {
    const client = this.client;
    this.client = null;
    // Closing the client also closes the transport and stops the server process.
    await client?.close();
  }
}

/** Connects to `client`, runs `fn`, and always cleans up afterwards. */
export async function withMCPClient<T>(
  client: MCPClient,
  fn: (client: MCPClient) => Promise<T>,
): Promise<T> {
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.cleanup();
  }
}

// For testing: `pnpm client`
async function main(): Promise<void> {
  const { command, args } = resolveServerCommand(documentServerPath());
  await withMCPClient(new MCPClient(command, args), async (client) => {
    const result = await client.listTools();
    console.log(JSON.stringify(result));
  });
}

if (isMainModule(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
