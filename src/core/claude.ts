import Anthropic from "@anthropic-ai/sdk";

type UserContent = Anthropic.UserMessageParam["content"];
type AssistantContent = Anthropic.AssistantMessageParam["content"];

export interface ChatParams {
  messages: Anthropic.MessageParam[];
  system?: string;
  stopSequences?: string[];
  tools?: Anthropic.Tool[];
  /** Turns on adaptive thinking. */
  thinking?: boolean;
}

function isMessage(value: unknown): value is Anthropic.Message {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    (value as { type?: unknown }).type === "message"
  );
}

export class Claude {
  readonly client: Anthropic;
  readonly model: string;

  constructor(model: string) {
    // Credentials come from the environment (ANTHROPIC_API_KEY).
    this.client = new Anthropic();
    this.model = model;
  }

  addUserMessage(
    messages: Anthropic.MessageParam[],
    message: Anthropic.Message | UserContent,
  ): void {
    messages.push({
      role: "user",
      content: isMessage(message) ? (message.content as UserContent) : message,
    });
  }

  addAssistantMessage(
    messages: Anthropic.MessageParam[],
    message: Anthropic.Message | AssistantContent,
  ): void {
    messages.push({
      role: "assistant",
      content: isMessage(message) ? (message.content as AssistantContent) : message,
    });
  }

  textFromMessage(message: Anthropic.Message): string {
    return message.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n");
  }

  async chat({
    messages,
    system,
    stopSequences = [],
    tools,
    thinking = false,
  }: ChatParams): Promise<Anthropic.Message> {
    const params: Anthropic.MessageCreateParamsNonStreaming = {
      model: this.model,
      max_tokens: 8000,
      messages,
      stop_sequences: stopSequences,
    };

    if (thinking) {
      params.thinking = { type: "adaptive" };
    }

    if (tools && tools.length > 0) {
      params.tools = tools;
    }

    if (system) {
      params.system = system;
    }

    return this.client.messages.create(params);
  }
}
