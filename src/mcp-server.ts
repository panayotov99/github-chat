import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import { isMainModule } from "./core/is-main.js";

export const mcp = new McpServer({ name: "DocumentMCP", version: "0.1.0" });

export const docs: Record<string, string> = {
  "deposition.md": "This deposition covers the testimony of Angela Smith, P.E.",
  "report.pdf": "The report details the state of a 20m condenser tower.",
  "financials.docx":
    "These financials outline the project's budget and expenditures.",
  "outlook.pdf":
    "This document presents the projected future performance of the system.",
  "plan.md": "The plan outlines the steps for the project's implementation.",
  "spec.txt":
    "These specifications define the technical requirements for the equipment.",
};

// TODO: Write a tool to read a doc
async function readDocContents({
  docId,
}: {
  docId: string;
}): Promise<CallToolResult> {
  const content = docs[docId];
  if (content === undefined) {
    throw new Error(`Doc with id ${docId} not found`);
  }
  return { content: [{ type: "text", text: content }] };
}

mcp.registerTool(
  "read_doc_contents",
  {
    description: "Read the contents of a document and return it as a string.",
    inputSchema: {
      docId: z.string().describe("Id of the document to read"),
    },
  },
  readDocContents,
);

// TODO: Write a tool to edit a doc

async function editDocument({
  docId,
  oldString,
  newString,
}: {
  docId: string;
  oldString: string;
  newString: string;
}): Promise<CallToolResult> {
  const content = docs[docId];
  if (content === undefined) {
    throw new Error(`Doc with id ${docId} not found`);
  }
  if (!content.includes(oldString)) {
    throw new Error(`Text to replace was not found in ${docId}`);
  }

  // A replacer function inserts newString literally (no `$&` / `$1` expansion).
  docs[docId] = content.replace(oldString, () => newString);
  return { content: [{ type: "text", text: `Updated ${docId}` }] };
}

mcp.registerTool(
  "edit_document",
  {
    description:
      "Edit a document by replacing a string in the documents content with a new string",
    inputSchema: {
      docId: z.string().describe("Id of the document to be edited"),
      oldString: z
        .string()
        .describe(
          "The text to replace. Must match exactly, including whitespace",
        ),
      newString: z
        .string()
        .describe("The text to insert in place of the old text"),
    },
  },
  editDocument,
);
{
}
// TODO: Write a resource to return all doc id's
// TODO: Write a resource to return the contents of a particular doc
// TODO: Write a prompt to rewrite a doc in markdown format
// TODO: Write a prompt to summarize a doc

async function main(): Promise<void> {
  // stdout carries the MCP protocol, so this server must never write to it.
  await mcp.connect(new StdioServerTransport());
}

if (isMainModule(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
