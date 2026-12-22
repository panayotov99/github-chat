import type Anthropic from "@anthropic-ai/sdk";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

import type { MCPClient } from "../mcp-client.js";

type ToolStatus = "success" | "error";

export class ToolManager {
  /** Gets all tools from the provided clients. */
  static async getAllTools(clients: Record<string, MCPClient>): Promise<Anthropic.Tool[]> {
    const tools: Anthropic.Tool[] = [];
    for (const client of Object.values(clients)) {
      const toolModels = await client.listTools();
      for (const t of toolModels) {
        tools.push({
          name: t.name,
          description: t.description,
          input_schema: t.inputSchema as Anthropic.Tool["input_schema"],
        });
      }
    }
    return tools;
  }

  /** Finds the first client that has the specified tool. */
  static async findClientWithTool(
    clients: MCPClient[],
    toolName: string,
  ): Promise<MCPClient | null> {
    for (const client of clients) {
      const tools = await client.listTools();
      if (tools.some((t) => t.name === toolName)) {
        return client;
      }
    }
    return null;
  }

  /** Builds a tool result part. */
  static buildToolResultPart(
    toolUseId: string,
    text: string,
    status: ToolStatus,
  ): Anthropic.ToolResultBlockParam {
    return {
      tool_use_id: toolUseId,
      type: "tool_result",
      content: text,
      is_error: status === "error",
    };
  }

  /** Executes a list of tool requests against the provided clients. */
  static async executeToolRequests(
    clients: Record<string, MCPClient>,
    message: Anthropic.Message,
  ): Promise<Anthropic.ToolResultBlockParam[]> {
    const toolRequests = message.content.filter(
      (block): block is Anthropic.ToolUseBlock => block.type === "tool_use",
    );
    const toolResultBlocks: Anthropic.ToolResultBlockParam[] = [];

    for (const toolRequest of toolRequests) {
      const { id: toolUseId, name: toolName } = toolRequest;
      const toolInput = (toolRequest.input ?? {}) as Record<string, unknown>;

      const client = await ToolManager.findClientWithTool(Object.values(clients), toolName);

      if (!client) {
        toolResultBlocks.push(
          ToolManager.buildToolResultPart(toolUseId, "Could not find that tool", "error"),
        );
        continue;
      }

      let toolResultPart: Anthropic.ToolResultBlockParam;
      try {
        const toolOutput: CallToolResult | null = await client.callTool(toolName, toolInput);
        const items = toolOutput?.content ?? [];
        const contentList = items.flatMap((item) => (item.type === "text" ? [item.text] : []));
        toolResultPart = ToolManager.buildToolResultPart(
          toolUseId,
          JSON.stringify(contentList),
          toolOutput?.isError ? "error" : "success",
        );
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        const errorMessage = `Error executing tool '${toolName}': ${reason}`;
        console.log(errorMessage);
        toolResultPart = ToolManager.buildToolResultPart(
          toolUseId,
          JSON.stringify({ error: errorMessage }),
          "error",
        );
      }

      toolResultBlocks.push(toolResultPart);
    }

    return toolResultBlocks;
  }
}
