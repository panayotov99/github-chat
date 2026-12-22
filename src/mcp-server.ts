import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { isMainModule } from "./core/is-main.js";

export const server = new McpServer({ name: "DocumentMCP", version: "0.1.0" });

export const docs: Record<string, string> = {
  "deposition.md": "This deposition covers the testimony of Angela Smith, P.E.",
  "report.pdf": "The report details the state of a 20m condenser tower.",
  "financials.docx": "These financials outline the project's budget and expenditures.",
  "outlook.pdf": "This document presents the projected future performance of the system.",
  "plan.md": "The plan outlines the steps for the project's implementation.",
  "spec.txt": "These specifications define the technical requirements for the equipment.",
};

// TODO: Write a tool to read a doc
// TODO: Write a tool to edit a doc
// TODO: Write a resource to return all doc id's
// TODO: Write a resource to return the contents of a particular doc
// TODO: Write a prompt to rewrite a doc in markdown format
// TODO: Write a prompt to summarize a doc

async function main(): Promise<void> {
  // stdout carries the MCP protocol, so this server must never write to it.
  await server.connect(new StdioServerTransport());
}

if (isMainModule(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
