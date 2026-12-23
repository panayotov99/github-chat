# MCP Chat

MCP Chat is a command-line interface application that enables interactive chat capabilities with AI models through the Anthropic API. The application supports document retrieval, command-based prompts, and extensible tool integrations via the MCP (Model Context Protocol) architecture.

Built with TypeScript on Node.js, using the official [Anthropic TypeScript SDK](https://github.com/anthropics/anthropic-sdk-typescript) and the [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk).

## Prerequisites

- Node.js 20 or later
- [pnpm](https://pnpm.io) 10 or later (run `corepack enable` to get the version this project pins)
- Anthropic API Key

## Setup

### Step 1: Configure the environment variables

Copy `.env.example` to `.env` in the project root and set both variables:

```bash
cp .env.example .env
```

```
CLAUDE_MODEL=""       # The Claude model to chat with, e.g. claude-opus-5-6
ANTHROPIC_API_KEY=""  # Enter your Anthropic API secret key
```

The app exits with an error if either one is empty.

`.env` (and any `.env.*` variant except `.env.example`) is git-ignored, so your key stays out of the repository. The file itself is plain text, so make it readable only by your user:

```bash
chmod 600 .env
```

Never put a real key in `.env.example`: that file is committed.

### Step 2: Install dependencies

```bash
pnpm install
```

### Step 3: Run the project

Development mode runs the TypeScript sources directly with [tsx](https://github.com/privatenumber/tsx), with no build step:

```bash
pnpm dev
```

Production mode compiles to `dist/` and runs plain JavaScript with Node:

```bash
pnpm build
pnpm start
```

## Usage

### Basic Interaction

Simply type your message and press Enter to chat with the model. If a request fails (for example a network or API error), the error is printed and the chat continues.

### Document Retrieval

Use the @ symbol followed by a document ID to include document content in your query:

```
> Tell me about @deposition.md
```

### Commands

Use the / prefix to execute commands defined in the MCP server:

```
> /format deposition.md
```

### Keyboard

| Key | Action |
| --- | --- |
| Tab | Complete a `/command` name or an `@document` ID. Press it twice to list all matches |
| Up / Down | Browse input history |
| Ctrl+C or Ctrl+D | Quit |

### Connecting extra MCP servers

Every MCP server script passed on the command line is started over stdio, and its tools become available to Claude alongside the built-in document server:

```bash
pnpm dev path/to/server.ts     # TypeScript: run through tsx
pnpm start path/to/server.js   # JavaScript: run with node
```

Servers must be `.ts`/`.mts`/`.cts` or `.js`/`.mjs`/`.cjs` files. Any other file type is rejected at startup.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run the app from source with tsx |
| `pnpm build` | Compile `src/` to `dist/` with `tsc` |
| `pnpm start` | Run the compiled app from `dist/` |
| `pnpm server` | Run the document MCP server on its own (speaks MCP over stdin/stdout) |
| `pnpm inspect` | Open MCP Inspector in the browser to call the server's tools by hand |
| `pnpm client` | Smoke test: start the document server, connect to it, disconnect |
| `pnpm typecheck` | Type-check without emitting files |
| `pnpm test` | Run the test suite (Node's built-in test runner) |

## Project structure

```
src/
├── main.ts               Entry point: loads .env, starts the MCP servers, runs the CLI
├── mcp-server.ts         The document MCP server ("DocumentMCP")
├── mcp-client.ts         Stdio MCP client wrapper
└── core/
    ├── claude.ts         Thin wrapper around the Anthropic SDK
    ├── chat.ts           Chat loop: calls Claude and runs tool calls until it answers
    ├── cli-chat.ts       @document mentions and /command prompts
    ├── cli.ts            Interactive prompt with Tab completion and history
    ├── tools.ts          Routes Claude's tool calls to the MCP client that provides the tool
    ├── server-command.ts Picks how to launch an MCP server script
    ├── text.ts           Small text helpers
    └── is-main.ts        Detects whether a module is the program entry point
test/                     Unit tests, plus a real stdio connection to the document server
```

## Development

### Adding New Documents

Edit the `src/mcp-server.ts` file to add new documents to the `docs` object.

### Implementing MCP Features

To fully implement the MCP features:

1. Complete the TODOs in `src/mcp-server.ts` (register tools, resources and prompts on the `McpServer`)
2. Implement the missing functionality in `src/mcp-client.ts` (call the matching methods on `this.session()`)

### Type checking and tests

```bash
pnpm typecheck
pnpm test
```

The TypeScript compiler runs in strict mode. There is no linter configured yet.
