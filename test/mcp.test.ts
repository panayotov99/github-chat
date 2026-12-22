import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

import { resolveServerCommand } from "../src/core/server-command.ts";
import { MCPClient, withMCPClient } from "../src/mcp-client.ts";

const serverPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/mcp-server.ts");

describe("MCP stdio connection", () => {
  it("starts the document server and completes the MCP handshake", async () => {
    const { command, args } = resolveServerCommand(serverPath);
    await withMCPClient(new MCPClient(command, args), async (client) => {
      const info = client.session().getServerVersion();
      assert.equal(info?.name, "DocumentMCP");
      await client.session().ping();
    });
  });

  it("session() throws before connect()", () => {
    assert.throws(() => new MCPClient("node", []).session(), /not initialized/);
  });

  it("picks a launcher by file type", () => {
    assert.deepEqual(resolveServerCommand("server.js"), { command: process.execPath, args: ["server.js"] });
    assert.equal(resolveServerCommand("server.ts").args.at(-1), "server.ts");
    assert.throws(() => resolveServerCommand("server.rb"), /expected a TypeScript \(\.ts\) or JavaScript \(\.js\) file/);
  });
});
