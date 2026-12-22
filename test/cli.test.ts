import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Prompt } from "@modelcontextprotocol/sdk/types.js";

import { getCommandSuggestion, getCompletions } from "../src/core/cli.ts";

const prompts: Prompt[] = [
  { name: "format", description: "Rewrite a doc in markdown", arguments: [{ name: "doc_id" }] },
  { name: "summarize", description: "Summarize a doc", arguments: [{ name: "doc_id" }] },
];
const resources = ["deposition.md", "report.pdf", "plan.md"];

const texts = (text: string) => getCompletions(text, prompts, resources).items.map((i) => i.text);

describe("getCompletions", () => {
  it("completes @mentions anywhere in the line, case-insensitively", () => {
    assert.deepEqual(texts("Tell me about @"), resources);
    assert.deepEqual(texts("Tell me about @De"), ["deposition.md"]);
    assert.equal(getCompletions("about @rep", prompts, resources).replace, "rep");
  });

  it("completes command names after /", () => {
    assert.deepEqual(texts("/"), ["format", "summarize"]);
    assert.deepEqual(texts("/su"), ["summarize"]);
    const [item] = getCompletions("/fo", prompts, resources).items;
    assert.deepEqual(item, { text: "format", display: "/format", meta: "Rewrite a doc in markdown" });
  });

  it("offers every doc after a known command and a space", () => {
    assert.deepEqual(texts("/format "), resources);
    assert.deepEqual(texts("/unknown "), []);
  });

  it("completes the doc argument of a command", () => {
    assert.deepEqual(texts("/format pl"), ["plan.md"]);
    assert.equal(getCompletions("/format pl", prompts, resources).replace, "pl");
  });

  it("offers nothing for plain text", () => {
    assert.deepEqual(texts("hello"), []);
  });
});

describe("getCommandSuggestion", () => {
  it("suggests the first argument of a known command", () => {
    assert.equal(getCommandSuggestion("/format", prompts), " doc_id");
    assert.equal(getCommandSuggestion("/nope", prompts), null);
    assert.equal(getCommandSuggestion("/format x", prompts), null);
    assert.equal(getCommandSuggestion("format", prompts), null);
  });
});
