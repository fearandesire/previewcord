---
type: adr
status: accepted
date: 2026-12-25
related: [0010]
---

# 0012 — Serve MCP from the CLI, without the SDK at runtime

## Context

Some MCP clients call tools but give the agent no shell, so the skill and the CLI do not reach them. `npx previewcord` installs only `playwright-core` (ADR 0010). The official `@modelcontextprotocol/sdk` 1.32.3 is 4.5 MB unpacked before its own dependencies.

## Decision

1. `previewcord mcp` is a subcommand of the existing package. It calls the library and holds no rendering, validation or payload parsing of its own.
2. The protocol is written by hand: newline-delimited JSON-RPC on stdin and stdout, for the few methods that tools and prompts need. The SDK is a dev dependency. Its client drives the tests, and a test compares the supported protocol versions with the SDK's list.
3. `dist/mcp.js` is its own entry, which `cli.ts` imports only for this command. `budgets.json` caps its size, and the package smoke test fails if installing the CLI brings in anything but `playwright-core`.
4. Module payloads, from disk or from git, load in a new child process on each call, for at most 30 seconds. The server outlives many edits, and an import in its own process would keep returning the first version. A module that exits or hangs fails that call and leaves the server running.
5. Only the protocol writes to stdout. The child's stdout is the server's stderr, so nothing a payload module prints can reach the client.

## Consequences

- A new MCP protocol version needs an edit to `PROTOCOL_VERSIONS`; updating the SDK makes the test fail until then.
- There is no HTTP transport.
- `render_preview` and `compare_payloads` are not marked read-only, because they write files. A single-file `output_path` must end in `.png` or `.html`, and an isolated export refuses a folder whose `manifest.json` is not its own.
