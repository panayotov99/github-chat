import path from "node:path";
import { fileURLToPath } from "node:url";

export interface ServerCommand {
  command: string;
  args: string[];
}

/**
 * Works out how to launch an MCP server script over stdio, on the same Node
 * binary that runs this app:
 * - `.ts` / `.mts` / `.cts` files run through the `tsx` loader
 * - `.js` / `.mjs` / `.cjs` files run directly
 */
export function resolveServerCommand(scriptPath: string): ServerCommand {
  const ext = path.extname(scriptPath).toLowerCase();

  if (ext === ".ts" || ext === ".mts" || ext === ".cts") {
    return {
      command: process.execPath,
      args: ["--import", import.meta.resolve("tsx"), scriptPath],
    };
  }

  if (ext === ".js" || ext === ".mjs" || ext === ".cjs") {
    return { command: process.execPath, args: [scriptPath] };
  }

  throw new Error(
    `Unsupported MCP server script "${scriptPath}": expected a TypeScript (.ts) or JavaScript (.js) file.`,
  );
}

/**
 * The bundled document server, next to this app's own sources:
 * `src/mcp-server.ts` when run with tsx, `dist/mcp-server.js` when built.
 */
export function documentServerPath(): string {
  const here = fileURLToPath(import.meta.url);
  const ext = path.extname(here);
  return path.resolve(path.dirname(here), "..", `mcp-server${ext}`);
}
