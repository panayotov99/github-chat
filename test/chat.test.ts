import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

import type Anthropic from "@anthropic-ai/sdk";

import { Chat } from "../src/core/chat.ts";
import { Claude, type ChatParams } from "../src/core/claude.ts";
import { resolveServerCommand } from "../src/core/server-command.ts";
import { MCPClient, withMCPClient } from "../src/mcp-client.ts";

process.env.ANTHROPIC_API_KEY ??= "test-key"; // the real client is built but never called

const serverPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../src/mcp-server.ts",
);

/** Builds an assistant response the way the Messages API would return it. */
function assistantMessage(
  content: unknown[],
  stopReason: "tool_use" | "end_turn",
): Anthropic.Message {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "fake-model",
    content,
    stop_reason: stopReason,
    stop_sequence: null,
    usage: { input_tokens: 0, output_tokens: 0 },
  } as unknown as Anthropic.Message;
}

/**
 * A Claude that never calls the API: `chat()` replays scripted responses and
 * records every request it receives. Everything else is the real class.
 */
class ScriptedClaude extends Claude {
  readonly requests: ChatParams[] = [];
  private readonly script: Anthropic.Message[];

  constructor(script: Anthropic.Message[]) {
    super("fake-model");
    this.script = script;
  }

  override async chat(params: ChatParams): Promise<Anthropic.Message> {
    // Copy the history: Chat keeps appending to the same array afterwards.
    this.requests.push({ ...params, messages: [...params.messages] });
    const next = this.script.shift();
    if (!next) throw new Error("ScriptedClaude ran out of responses");
    return next;
  }
}

/** Runs one chat turn against the real document server. */
async function runTurn(claude: ScriptedClaude, query: string): Promise<string> {
  const { command, args } = resolveServerCommand(serverPath);
  return withMCPClient(new MCPClient(command, args), (client) =>
    new Chat(claude, { docClient: client }).run(query),
  );
}

/** The tool_result blocks Chat sent back to Claude in a given request. */
function toolResults(request: ChatParams | undefined): Anthropic.ToolResultBlockParam[] {
  const last = request?.messages.at(-1);
  assert.equal(last?.role, "user");
  assert.ok(Array.isArray(last.content));
  return last.content.filter(
    (block): block is Anthropic.ToolResultBlockParam => block.type === "tool_result",
  );
}

describe("Chat tool-use loop (scripted Claude, real MCP server)", () => {
  it("runs a requested tool on the server and returns Claude's final answer", async () => {
    const claude = new ScriptedClaude([
      assistantMessage(
        [
          { type: "text", text: "Let me read that document." },
          {
            type: "tool_use",
            id: "toolu_1",
            name: "read_doc_contents",
            input: { docId: "plan.md" },
          },
        ],
        "tool_use",
      ),
      assistantMessage([{ type: "text", text: "It outlines the implementation steps." }], "end_turn"),
    ]);

    const answer = await runTurn(claude, "What does plan.md say?");

    assert.equal(answer, "It outlines the implementation steps.");
    assert.equal(claude.requests.length, 2);

    // The server's tools were offered to Claude.
    const toolNames = claude.requests[0]?.tools?.map((tool) => tool.name);
    assert.deepEqual(toolNames, ["read_doc_contents", "edit_document"]);

    // The tool really ran, and its output went back as a tool_result.
    assert.deepEqual(toolResults(claude.requests[1]), [
      {
        type: "tool_result",
        tool_use_id: "toolu_1",
        content: JSON.stringify([
          "The plan outlines the steps for the project's implementation.",
        ]),
        is_error: false,
      },
    ]);
  });

  it("reports a failing tool call to Claude as an error", async () => {
    const claude = new ScriptedClaude([
      assistantMessage(
        [
          {
            type: "tool_use",
            id: "toolu_2",
            name: "read_doc_contents",
            input: { docId: "nope.md" },
          },
        ],
        "tool_use",
      ),
      assistantMessage([{ type: "text", text: "That document doesn't exist." }], "end_turn"),
    ]);

    const answer = await runTurn(claude, "Read nope.md");

    assert.equal(answer, "That document doesn't exist.");
    const [result] = toolResults(claude.requests[1]);
    assert.equal(result?.tool_use_id, "toolu_2");
    assert.equal(result?.is_error, true);
    assert.match(String(result?.content), /Doc with id nope\.md not found/);
  });
});
