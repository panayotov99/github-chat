import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type Anthropic from "@anthropic-ai/sdk";
import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";

import { ToolManager } from "../src/core/tools.ts";
import type { MCPClient } from "../src/mcp-client.ts";

function fakeClient(tools: Tool[], call: (name: string) => Promise<CallToolResult | null>) {
  return {
    listTools: async () => tools,
    callTool: async (name: string) => call(name),
  } as unknown as MCPClient;
}

const readDoc: Tool = {
  name: "read_doc",
  description: "Read a doc",
  inputSchema: { type: "object", properties: { doc_id: { type: "string" } } },
};

function toolUseMessage(...names: string[]): Anthropic.Message {
  return {
    content: names.map((name, i) => ({ type: "tool_use", id: `tu_${i}`, name, input: {} })),
  } as unknown as Anthropic.Message;
}

describe("ToolManager", () => {
  it("converts MCP tools to Claude tool definitions", async () => {
    const tools = await ToolManager.getAllTools({ a: fakeClient([readDoc], async () => null) });
    assert.deepEqual(tools, [
      { name: "read_doc", description: "Read a doc", input_schema: readDoc.inputSchema },
    ]);
  });

  it("runs tool calls and reports text output, errors and unknown tools", async () => {
    const client = fakeClient([readDoc], async () => ({
      content: [{ type: "text", text: "contents" }],
    }));
    const failing = fakeClient([{ ...readDoc, name: "boom" }], async () => {
      throw new Error("kaput");
    });

    const results = await ToolManager.executeToolRequests(
      { client, failing },
      toolUseMessage("read_doc", "missing", "boom"),
    );

    assert.deepEqual(results[0], {
      tool_use_id: "tu_0",
      type: "tool_result",
      content: '["contents"]',
      is_error: false,
    });
    assert.deepEqual(results[1], {
      tool_use_id: "tu_1",
      type: "tool_result",
      content: "Could not find that tool",
      is_error: true,
    });
    assert.equal(results[2]?.is_error, true);
    assert.match(String(results[2]?.content), /Error executing tool 'boom': kaput/);
  });
});
