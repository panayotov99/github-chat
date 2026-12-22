import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

/**
 * True when the calling ES module is the script Node was started with
 * (rather than imported by another module). Pass `import.meta.url`.
 */
export function isMainModule(moduleUrl: string): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return pathToFileURL(realpathSync(entry)).href === moduleUrl;
  } catch {
    return false;
  }
}
