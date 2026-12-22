import type Anthropic from "@anthropic-ai/sdk";
import type { Prompt, PromptMessage } from "@modelcontextprotocol/sdk/types.js";

import type { MCPClient } from "../mcp-client.js";
import { Chat } from "./chat.js";
import type { Claude } from "./claude.js";
import { splitWords } from "./text.js";

/** The parts of an MCP client that CliChat needs to read docs and prompts. */
export type DocClient = Pick<MCPClient, "listPrompts" | "readResource" | "getPrompt">;

/** Pulls `@doc` mentions out of a query (the `@` is dropped). */
export function extractMentions(query: string): string[] {
  return splitWords(query)
    .filter((word) => word.startsWith("@"))
    .map((word) => word.slice(1));
}

/**
 * The prompt sent to Claude for a plain (non-command) query. Every line is
 * indented by 8 spaces except the blank separator lines.
 */
export function buildQueryPrompt(query: string, addedResources: string): string {
  const indent = "        ";
  // `null` marks a blank separator line (no indentation).
  const lines: Array<string | null> = [
    "The user has a question:",
    "<query>",
    query,
    "</query>",
    null,
    "The following context may be useful in answering their question:",
    "<context>",
    addedResources,
    "</context>",
    null,
    'Note the user\'s query might contain references to documents like "@report.docx". The "@" is only',
    'included as a way of mentioning the doc. The actual name of the document would be "report.docx".',
    "If the document content is included in this prompt, you don't need to use an additional tool to read the document.",
    "Answer the user's question directly and concisely. Start with the exact information they need. ",
    "Don't refer to or mention the provided context in any way - just use it to inform your answer.",
  ];
  const body = lines.map((line) => (line === null ? "" : indent + line)).join("\n");
  return `\n${body}\n${indent}`;
}

export class CliChat extends Chat {
  readonly docClient: DocClient;

  constructor(docClient: DocClient, clients: Record<string, MCPClient>, claudeService: Claude) {
    super(claudeService, clients);
    this.docClient = docClient;
  }

  async listPrompts(): Promise<Prompt[]> {
    return this.docClient.listPrompts();
  }

  async listDocsIds(): Promise<string[]> {
    return (await this.docClient.readResource("docs://documents")) as string[];
  }

  async getDocContent(docId: string): Promise<string> {
    return (await this.docClient.readResource(`docs://documents/${docId}`)) as string;
  }

  async getPrompt(command: string, docId: string): Promise<PromptMessage[]> {
    return this.docClient.getPrompt(command, { doc_id: docId });
  }

  protected async extractResources(query: string): Promise<string> {
    const mentions = extractMentions(query);

    const docIds = await this.listDocsIds();
    const mentionedDocs: Array<[string, string]> = [];

    for (const docId of docIds) {
      if (mentions.includes(docId)) {
        const content = await this.getDocContent(docId);
        mentionedDocs.push([docId, content]);
      }
    }

    return mentionedDocs
      .map(([docId, content]) => `\n<document id="${docId}">\n${content}\n</document>\n`)
      .join("");
  }

  protected async processCommand(query: string): Promise<boolean> {
    if (!query.startsWith("/")) {
      return false;
    }

    const words = splitWords(query);
    const command = (words[0] ?? "").replaceAll("/", "");

    const messages = await this.docClient.getPrompt(command, { doc_id: words[1] ?? "" });

    this.messages.push(...convertPromptMessagesToMessageParams(messages));
    return true;
  }

  protected override async processQuery(query: string): Promise<void> {
    if (await this.processCommand(query)) {
      return;
    }

    const addedResources = await this.extractResources(query);
    const prompt = buildQueryPrompt(query, addedResources);

    this.messages.push({ role: "user", content: prompt });
  }
}

/** Reads `type`/`text` from a content item, whatever shape the MCP SDK gave it. */
function textOf(item: unknown): string | null {
  if (typeof item !== "object" || item === null || Array.isArray(item)) {
    return null;
  }
  const { type, text } = item as { type?: unknown; text?: unknown };
  if (type !== "text") {
    return null;
  }
  return typeof text === "string" ? text : "";
}

export function convertPromptMessageToMessageParam(
  promptMessage: PromptMessage,
): Anthropic.MessageParam {
  const role = promptMessage.role === "user" ? "user" : "assistant";
  const content: unknown = promptMessage.content;

  const singleText = textOf(content);
  if (singleText !== null) {
    return { role, content: singleText };
  }

  if (Array.isArray(content)) {
    const textBlocks: Anthropic.TextBlockParam[] = [];
    for (const item of content) {
      const itemText = textOf(item);
      if (itemText !== null) {
        textBlocks.push({ type: "text", text: itemText });
      }
    }

    if (textBlocks.length > 0) {
      return { role, content: textBlocks };
    }
  }

  return { role, content: "" };
}

export function convertPromptMessagesToMessageParams(
  promptMessages: PromptMessage[],
): Anthropic.MessageParam[] {
  return promptMessages.map(convertPromptMessageToMessageParam);
}
