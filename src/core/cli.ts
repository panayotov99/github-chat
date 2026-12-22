import { stdin, stdout } from "node:process";
import * as readline from "node:readline/promises";

import type { Prompt } from "@modelcontextprotocol/sdk/types.js";

import type { CliChat } from "./cli-chat.js";
import { splitWords } from "./text.js";

export interface CompletionItem {
  /** Text that replaces `CompletionResult.replace`. */
  text: string;
  display: string;
  meta?: string;
}

export interface CompletionResult {
  items: CompletionItem[];
  /** The text just before the cursor that the completion replaces. */
  replace: string;
}

const NO_COMPLETIONS: CompletionResult = { items: [], replace: "" };

function resourcesStartingWith(resources: string[], prefix: string): CompletionItem[] {
  const lower = prefix.toLowerCase();
  return resources
    .filter((id) => id.toLowerCase().startsWith(lower))
    .map((id) => ({ text: id, display: id, meta: "Resource" }));
}

/**
 * Completion rules:
 * - `@<prefix>`          → document ids
 * - `/<prefix>`          → command (MCP prompt) names
 * - `/<command> `        → every document id, as the command's argument
 * - `/<command> <prefix>` → document ids
 */
export function getCompletions(
  textBeforeCursor: string,
  prompts: Prompt[],
  resources: string[],
): CompletionResult {
  const lastAt = textBeforeCursor.lastIndexOf("@");
  if (lastAt !== -1) {
    const prefix = textBeforeCursor.slice(lastAt + 1);
    return { items: resourcesStartingWith(resources, prefix), replace: prefix };
  }

  if (!textBeforeCursor.startsWith("/")) {
    return NO_COMPLETIONS;
  }

  const parts = splitWords(textBeforeCursor.slice(1));
  const endsWithSpace = /\s$/.test(textBeforeCursor);

  if (parts.length <= 1 && !endsWithSpace) {
    const cmdPrefix = parts[0] ?? "";
    return {
      items: prompts
        .filter((prompt) => prompt.name.startsWith(cmdPrefix))
        .map((prompt) => ({
          text: prompt.name,
          display: `/${prompt.name}`,
          meta: prompt.description ?? "",
        })),
      replace: cmdPrefix,
    };
  }

  if (parts.length === 1 && endsWithSpace) {
    const isKnownCommand = prompts.some((prompt) => prompt.name === parts[0]);
    return isKnownCommand
      ? { items: resources.map((id) => ({ text: id, display: id })), replace: "" }
      : NO_COMPLETIONS;
  }

  if (parts.length >= 2) {
    const docPrefix = endsWithSpace ? "" : (parts.at(-1) ?? "");
    return { items: resourcesStartingWith(resources, docPrefix), replace: docPrefix };
  }

  return NO_COMPLETIONS;
}

/** Ghost-text hint for a complete command, e.g. `/format` → ` doc_id`. */
export function getCommandSuggestion(text: string, prompts: Prompt[]): string | null {
  if (!text.startsWith("/")) return null;

  const parts = splitWords(text.slice(1));
  if (parts.length !== 1) return null;

  const prompt = prompts.find((p) => p.name === parts[0]);
  const firstArg = prompt?.arguments?.[0];
  return firstArg ? ` ${firstArg.name}` : null;
}

export class CliApp {
  readonly agent: CliChat;
  resources: string[] = [];
  prompts: Prompt[] = [];

  constructor(agent: CliChat) {
    this.agent = agent;
  }

  async initialize(): Promise<void> {
    await this.refreshResources();
    await this.refreshPrompts();
  }

  async refreshResources(): Promise<void> {
    try {
      this.resources = await this.agent.listDocsIds();
    } catch (error) {
      console.log(`Error refreshing resources: ${errorMessage(error)}`);
    }
  }

  async refreshPrompts(): Promise<void> {
    try {
      this.prompts = await this.agent.listPrompts();
    } catch (error) {
      console.log(`Error refreshing prompts: ${errorMessage(error)}`);
    }
  }

  /** readline completer: returns [candidates, text being completed]. */
  private complete(line: string): [string[], string] {
    const { items, replace } = getCompletions(line, this.prompts, this.resources);
    // readline appends `candidate.slice(replace.length)`, so candidates must
    // start with exactly what was typed.
    const candidates = items.map((item) => item.text).filter((text) => text.startsWith(replace));
    // A finished command completes to "<command> ", ready for its document argument.
    const hint = getCommandSuggestion(line, this.prompts);
    if (hint && candidates.length === 1 && candidates[0] === replace) {
      return [[`${replace} `], replace];
    }
    return [candidates, replace];
  }

  async run(): Promise<void> {
    const rl = readline.createInterface({
      input: stdin,
      output: stdout,
      completer: (line: string) => this.complete(line),
      historySize: 1000,
      terminal: stdin.isTTY,
    });

    let closed = false;
    // Settles when input ends (Ctrl+D, end of piped input) or on Ctrl+C. A pending
    // rl.question() is not always settled by close(), so the loop races this.
    const closedSignal = new Promise<null>((resolve) => {
      rl.once("close", () => {
        closed = true;
        resolve(null);
      });
    });
    // Ctrl+C at the prompt exits the app.
    rl.on("SIGINT", () => rl.close());

    try {
      while (!closed) {
        let userInput: string | null;
        try {
          userInput = await Promise.race([rl.question("> "), closedSignal]);
        } catch (error) {
          if (closed) break;
          throw error;
        }
        if (userInput === null) break;

        if (!userInput.trim()) {
          continue;
        }

        try {
          const response = await this.agent.run(userInput);
          console.log(`\nResponse:\n${response}`);
        } catch (error) {
          console.error(`\nError: ${errorMessage(error)}`);
        }
      }
    } finally {
      rl.close();
    }
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
