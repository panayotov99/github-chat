import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PromptMessage } from "@modelcontextprotocol/sdk/types.js";

import { Claude } from "../src/core/claude.ts";
import {
  CliChat,
  type DocClient,
  buildQueryPrompt,
  convertPromptMessageToMessageParam,
  extractMentions,
} from "../src/core/cli-chat.ts";

process.env.ANTHROPIC_API_KEY ??= "test-key"; // the client is built but never called here

class FakeDocClient implements DocClient {
  calls: Array<[string, Record<string, string>]> = [];
  docs: Record<string, string> = {
    "plan.md": "The plan",
    "spec.txt": "The spec",
  };
  async listPrompts() {
    return [];
  }
  async readResource(uri: string): Promise<unknown> {
    if (uri === "docs://documents") return Object.keys(this.docs);
    return this.docs[uri.replace("docs://documents/", "")];
  }
  async getPrompt(
    name: string,
    args: Record<string, string>,
  ): Promise<PromptMessage[]> {
    this.calls.push([name, args]);
    return [
      {
        role: "user",
        content: { type: "text", text: `${name} ${args.docId}` },
      },
    ];
  }
}

/** Runs only the query-processing step, without calling Claude. */
class TestableCliChat extends CliChat {
  process(query: string) {
    return this.processQuery(query);
  }
}

describe("CliChat", () => {
  it("extracts @mentions", () => {
    assert.deepEqual(
      extractMentions("compare @plan.md and  @spec.txt please"),
      ["plan.md", "spec.txt"],
    );
  });

  it("inlines mentioned docs into the prompt", async () => {
    const chat = new TestableCliChat(
      new FakeDocClient(),
      {},
      new Claude("model"),
    );
    await chat.process("Tell me about @plan.md");
    assert.equal(chat.messages.length, 1);
    const expected = buildQueryPrompt(
      "Tell me about @plan.md",
      '\n<document id="plan.md">\nThe plan\n</document>\n',
    );
    assert.deepEqual(chat.messages[0], { role: "user", content: expected });
  });

  it("turns /commands into MCP prompt messages", async () => {
    const docClient = new FakeDocClient();
    const chat = new TestableCliChat(docClient, {}, new Claude("model"));
    await chat.process("/format plan.md");
    assert.deepEqual(docClient.calls, [["format", { docId: "plan.md" }]]);
    assert.deepEqual(chat.messages, [
      { role: "user", content: "format plan.md" },
    ]);
  });
});

describe("convertPromptMessageToMessageParam", () => {
  it("maps single text content to a string", () => {
    assert.deepEqual(
      convertPromptMessageToMessageParam({
        role: "assistant",
        content: { type: "text", text: "hi" },
      }),
      { role: "assistant", content: "hi" },
    );
  });

  it("keeps only text blocks from list content", () => {
    const message = {
      role: "user",
      content: [
        { type: "text", text: "a" },
        { type: "image", data: "", mimeType: "image/png" },
        { type: "text", text: "b" },
      ],
    } as unknown as PromptMessage;
    assert.deepEqual(convertPromptMessageToMessageParam(message), {
      role: "user",
      content: [
        { type: "text", text: "a" },
        { type: "text", text: "b" },
      ],
    });
  });

  it("falls back to empty content", () => {
    const message = {
      role: "user",
      content: { type: "image", data: "", mimeType: "image/png" },
    } as PromptMessage;
    assert.deepEqual(convertPromptMessageToMessageParam(message), {
      role: "user",
      content: "",
    });
  });
});
