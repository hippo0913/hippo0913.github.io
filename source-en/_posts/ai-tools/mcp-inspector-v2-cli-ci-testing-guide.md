---
title: "MCP Inspector v2 CLI: Smoke Tests, --strict & --load"
date: 2026-12-27 23:25:00
updated: 2026-12-27 23:25:00
tags:
  - MCP
  - Engineering
  - Hooks
categories:
  - AI Tools
description: "Hands-on with @modelcontextprotocol/inspector 2.21.0: stdio/HTTP smoke tests, --strict schema checks, --load benchmarks, mcpdo & exit codes."
cover: /img/ai-tools/mcp-inspector-cli-ci-cover.webp
---

After writing an MCP server, the slowest part of iteration is often restarting Claude Code or Antigravity after every one-line change just to chat through a manual sanity check. The legacy v1 line of `@modelcontextprotocol/inspector` reaches end-of-life on January 1, 2027. Version `2.21.0`, shipped in late December 2026, consolidates the Web UI, headless `--cli`, terminal `--tui`, and the persistent connection tool `mcpdo` into a single package ready for local regression checks and CI gates.

Based on live tests on Ubuntu Linux 6.8 with Node `v22.24.0`, `@modelcontextprotocol/inspector@2.21.0`, `@modelcontextprotocol/server@2.6.0`, and `@modelcontextprotocol/node@2.1.3`, this guide covers v1 migration breaks, stdio and Streamable HTTP smoke tests, `--strict` schema checks, `--load` latency gates, and the real-world limits of `mcpdo`.

<!-- more -->

---

## 1. With v1 Reaching EOL, What Changed in v2.21.0?

The legacy v1 release split functionality across multiple sub-packages, with final security patches published under `v1-latest` until January 1, 2027. If you still have v1 debug commands or CI scripts, check these breaking changes before upgrading to `v2.21.0`:

| Area | Legacy v1 | v2.21.0 (Verified) |
| :--- | :--- | :--- |
| Package & entrypoints | Split sub-packages centered on Web UI | Single `@modelcontextprotocol/inspector` package with `--web` / `--cli` / `--tui` and `mcpdo` |
| Node engine floor | Looser requirement | Strict `^22.23.4 \|\| ^24.22.1 \|\| >=26.12.1` |
| Tool error exit code | Tools returning `isError: true` often exited `0` | Distinct non-zero exit codes by failure class (e.g. `5` for tool error, `3` for auth) |
| Config file semantics | `--config` mixed read and write | `--config` is strictly read-only; writable catalog moves to `--catalog` (`~/.mcp-inspector/mcp.json`) |
| Auth env var | `MCP_PROXY_AUTH_TOKEN` | Renamed to `MCP_INSPECTOR_API_TOKEN` (for Web/API auth; old name kept only as fallback) |
| New automation tools | Basic RPC calls only | Adds `--strict` schema portability gate, `--load` benchmark engine, `--server-card` (SEP-2127) |

Two changes trip up older pipelines most often. First, exit codes are now strict: a tool returning `isError: true` used to pass CI silently unless you parsed JSON with `jq`, whereas v2 immediately exits with code `5`. Second, `--config` and `--catalog` are cleanly separated—pass `--config` in CI to read a repo-tracked `mcp.json`; it errors immediately if the file is missing and never writes back to disk.

---

## 2. Stdio and Streamable HTTP Smoke Tests

Before wiring a custom MCP server into an agent client—whether following [Google Antigravity MCP & MCP Apps](/en/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) or [Connect Claude Code to Tools via MCP](/en/2026/03/18/ai-tools/official-docs/mcp/)—verify the handshake, argument typing, and error paths directly with `--cli`.

### 1. Local Stdio: Schema-Aware Typing and Exit Codes

One strict CLI syntax rule: mode flags (`--cli`, `--web`, `--tui`) must appear immediately after `mcp-inspector`, before any target command or options.

For these tests, we built a minimal stdio server using `@modelcontextprotocol/server@2.6.0` exposing two tools: `lookup_zip` (accepting string `zip` and boolean `includeMeta`) and `divide` (returning `isError: true` when `b` is `0`). Replace `./stdio-server.mjs` with your own entrypoint:

```bash
# 1. List tools (--quiet suppresses banners and server stderr for clean piping)
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/list --format json --quiet

# 2. Typed by inputSchema: 00501 stays string "00501", true parses as boolean
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=00501 --tool-arg includeMeta=true \
  --format json --quiet

# 3. Skip key=value coercion and send raw JSON via --tool-args-json (mutually exclusive with --tool-arg)
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-args-json '{"zip":"00501","includeMeta":false}' \
  --format json --quiet
```

The second command returns the verified output below—the leading-zero postal code stays a string while `includeMeta` parses as a `boolean`:

```json
{"result":{"content":[{"type":"text","text":"{\"zip\":\"00501\",\"zipType\":\"string\",\"includeMeta\":true,\"includeMetaType\":\"boolean\"}"}]}}
```

Calling `divide(10, 0)` prints the tool payload to stdout, emits a structured error envelope on stderr, and exits with code `5`:

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name divide \
  --tool-arg a=10 --tool-arg b=0 --format json --quiet
echo "EXIT=$?"
```

```text
{"result":{"content":[{"type":"text","text":"Division by zero is not allowed"}],"isError":true}}
{"error":{"code":"tool_is_error","message":"Tool 'divide' returned isError:true."}}
EXIT=5
```

If you prefer not to hardcode the launch command in scripts, place a read-only `ci-mcp.json` (standard `mcpServers` format) in the repo and target it with `--config ./ci-mcp.json --server local-stdio` (verified `EXIT=0`):

```json
{
  "mcpServers": {
    "local-stdio": {
      "command": "node",
      "args": ["stdio-server.mjs"]
    }
  }
}
```

### 2. Remote Streamable HTTP: Transport Auto-Detection and Non-Interactive Auth

`v2.21.0` infers the transport from the target: URLs ending in `/mcp` default to `http` (Streamable HTTP), `/sse` defaults to `sse`, and commands default to `stdio`. You only need `--transport http` for non-standard paths.

We launched a stateless Streamable HTTP server with `NodeStreamableHTTPServerTransport` from `@modelcontextprotocol/node@2.1.3` (`sessionIdGenerator: undefined`) at `http://127.0.0.1:18765/mcp` requiring an `X-API-Key` header, and tested both missing and valid credentials:

```bash
# 1. Missing credential + --stored-auth-only (prevents CI from hanging on interactive OAuth)
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --method tools/list --stored-auth-only --format json --quiet
echo "EXIT=$?"

# 2. Authenticate with --header and call a tool
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=10001 --tool-arg includeMeta=true \
  --format json --quiet
echo "EXIT=$?"
```

Omitting `X-API-Key` immediately returns `{"error":{"code":"auth_required","message":"Error POSTing to endpoint: {\"error\":\"Unauthorized\"}"}}` with exit code `3`; supplying `--header` exits `0`. Testing an unopened port `http://127.0.0.1:19999/mcp` with `--connect-timeout 1500` returns `{"error":{"code":"unreachable","message":"fetch failed","cause":"connect ECONNREFUSED 127.0.0.1:19999"}}` with exit code `4`.

---

## 3. Catch Cross-Client Schema Breakage with `--strict`

A common MCP server pitfall is registering tools that work fine in Claude Code, only to be rejected or have constraints silently dropped by clients using a single-`type` OpenAPI subset (such as Gemini function declarations).

`v2.21.0` adds `--strict` to `--method tools/list` to audit every tool's `inputSchema` for cross-client portability. Testing two intentionally unportable schemas produced one warning and one hard failure:

1. **Type-array union (Warning, exits `0`)**: Writing `z.union([z.string(), z.number()])` in Zod serializes to `"type": ["string", "number"]`. Running `--strict` prints a clear warning on stderr:

```text
Warning: tool "bad_filter"
  Path: inputSchema.properties.filter
  Issue: `type` is an array (["string","number"]). This is legal JSON Schema, and some model providers recommend it for nullable fields, but it is less portable: a client that maps tool schemas onto a single-`type` dialect (such as the OpenAPI subset used for Gemini function declarations) may reject the tool or drop the constraint.
  Suggestion: Split it into `anyOf` branches, each with a single `type` — `{"anyOf": [{"type": "string"}, {"type": "number"}]}`.

0 errors, 1 warning across 1 tool.
```

2. **Bare boolean schema (Error, exits `6`)**: Hand-written JSON Schemas sometimes define an unconstrained field as `"payload": true`. Registering that via `fromJsonSchema` and running `--strict`:

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./bad-schema-server.mjs \
  --method tools/list --strict --format json --quiet
echo "STRICT_EXIT=$?"
```

Inspector embeds `schemaFindings` in the JSON output, prints the exact path and rewrite guidance to stderr, and halts with **exit code `6`**:

```text
Error: tool "broken_payload"
  Path: inputSchema.properties.payload
  Issue: Bare `true` used where a schema object is expected.
  Suggestion: Declare what the value actually is — e.g. `{"type": "object", "additionalProperties": true}` for a free-form object. That is a deliberate change of contract, not an equivalent rewrite: `true` accepts any JSON value at all.

1 error, 0 warnings across 1 tool.
{"error":{"code":"schema_unportable","message":"1 tool schema portability error found (--strict)."}}
STRICT_EXIT=6
```

Adding `--method tools/list --strict` to PR checks blocks these client-specific schema bugs before they merge.

---

## 4. One-Line Concurrency Benchmarks and Regression Gates with `--load`

Most teams ship MCP servers without load testing, only discovering connection-pool exhaustion or tail-latency spikes when a dozen agent sessions hit the endpoint concurrently. Instead of writing custom k6 scripts to speak JSON-RPC, `v2.21.0` includes a built-in load generator in `--cli`.

Running 8 concurrent workers for 200 requests against our stateless Streamable HTTP server, saving `./baseline.json`, and enforcing `p99 <= 200ms` with zero errors:

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --method tools/call --tool-name lookup_zip --tool-arg zip=10001 \
  --load --load-concurrency 8 --load-requests 200 \
  --load-max-p99 200 --load-max-error-rate 0 \
  --format json --quiet > ./baseline.json
```

Observed metrics on this host (`EXIT=0`, core fields excerpted):

```json
{
  "result": {
    "tool": "lookup_zip",
    "concurrency": 8,
    "requestLimit": 200,
    "requests": 200,
    "ok": 200,
    "toolErrors": 0,
    "errors": 0,
    "errorRate": 0,
    "elapsedMs": 490.27,
    "throughput": 407.94,
    "okThroughput": 407.94,
    "latencyMs": {
      "min": 12.48,
      "mean": 19.18,
      "p50": 16.82,
      "p90": 29.25,
      "p95": 30.92,
      "p99": 49.79,
      "p999": 51.98,
      "max": 51.98
    }
  }
}
```

Next, we tested two failure gates. Tightening `--load-max-p99` to `0.01` immediately triggers exit code `10`:

```text
{"error":{"code":"load_p99_exceeded","message":"Load threshold exceeded: p99 latency 27.53ms is above --load-max-p99 0.01ms."}}
EXIT=10
```

Passing `--load-baseline ./baseline.json --load-max-regression 50` (the run shape—tool, concurrency, request limit—must match the baseline, or it exits `1`) prints per-metric diffs on stderr:

```text
Baseline ./baseline.json: p50 16.82ms -> 18.77ms (+11.59% worse), p99 49.79ms -> 47.01ms (-5.58% worse), error rate 0% -> 0% (0 pts worse), ok throughput 407.94/s -> 377.68/s (+7.42% worse)
EXIT=0
```

For multi-endpoint servers, `--load-scenario <file>` runs weighted mixes across `tools/call`, `resources/read`, and `prompts/get`, while `--load-churn` stresses session connect/disconnect cycles.

---

## 5. CI Exit Code Reference and Ready-to-Use Gate Script

Verified directly against `v2.21.0` CLI source constants (entries marked "tested" were triggered live above):

| Exit Code | Constant | Trigger Condition |
| :--- | :--- | :--- |
| `0` | `OK` | Call, validation, or load test passed (tested) |
| `1` | `USAGE` | Invalid flags, unknown option, baseline mismatch, or unexpected error (tested) |
| `2` | `NO_APP` | `--app-info` found no MCP App UI attached to the tool |
| `3` | `AUTH_REQUIRED` | Server returned 401/auth required under `--stored-auth-only` (tested) |
| `4` | `UNREACHABLE` | DNS failure, connection refused, or `--connect-timeout` exceeded (tested) |
| `5` | `TOOL_ERROR` | Tool returned `isError: true` or tool name not found (tested) |
| `6` | `SCHEMA_UNPORTABLE` | `--method tools/list --strict` found error-severity portability issues (tested) |
| `7` / `8` / `9` / `13` | `SKILL_*` | SEP-2640 `--verify` failed, incomplete, missing digests (`9` requires `--require-digests`), or empty catalog |
| `10` | `LOAD_THRESHOLD_EXCEEDED` | `--load` breached p50/p95/p99, error rate, throughput, or regression limit (tested) |
| `11` | `RATE_LIMITED` | Server rate-limited the request |
| `12` | `FETCH_REFUSED` | Built-in SSRF guard (`fetch_refused`) blocked a private or special IPv6 target |
| `14` | `SERVER_EXITED` | Stdio child process exited unexpectedly |
| `15` | `SERVER_CARD_CHECK_FAILED` | `--server-card` (SEP-2127) verification failed |

Following the CI drift-prevention approach from [Cross-Tool SSOT Architecture for AGENTS.md, Skills & MCP](/en/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/), drop this script into GitHub Actions to gate schema portability, tool health, and tail latency in one pass:

```bash
#!/usr/bin/env bash
set -euo pipefail

# For authenticated Streamable HTTP servers; for stdio, drop --header and use TARGET=("$@")
TARGET="${1:?Usage: $0 <mcp-http-url>}"
: "${MCP_API_KEY:?MCP_API_KEY is required}"

export MCP_INSPECTOR_SECRET_STORE=memory
INSPECTOR=(npx --yes @modelcontextprotocol/inspector@2.21.0 --cli)

# 1. Cross-client schema portability gate (exits 6 on error-severity findings)
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/list --strict --format json --quiet >/dev/null

# 2. Core tool smoke test (exits 5 if tool returns isError:true)
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=00501 --format json --quiet >/dev/null

# 3. Lightweight concurrency & p99 gate (exits 10 on threshold breach)
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=10001 \
  --load --load-concurrency 8 --load-requests 200 \
  --load-max-p99 200 --load-max-error-rate 0 --format json --quiet
```

---

## 6. Experimental `mcpdo` Connection CLI and 4 Real-World Limits

Alongside one-shot `--cli`, `v2.21.0` ships an experimental `mcpdo` binary backed by a local daemon so you can `connect` once and run multiple commands without restarting the server process each time.

Install globally or add `./node_modules/.bin` to `PATH` first (or wrap `npx` in a shell function). Use `eval "$(mcpdo private)"` for a shell-isolated daemon and set `--idle-timeout` to avoid orphaned processes:

```bash
# Option A: install globally (or install locally and export PATH="./node_modules/.bin:$PATH")
npm install -g @modelcontextprotocol/inspector@2.21.0

# Start a shell-isolated private daemon (exports MCPDO_DAEMON_DIR and MCPDO_DAEMON_TOKEN only)
eval "$(mcpdo private)"

# Name the connection with global --connection (shorthand --conn; no --name or --as)
mcpdo --connection demo-http connect \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --idle-timeout 60s --format json

# Reuse the connection (key:=value args are also typed by inputSchema)
mcpdo @demo-http tools/list --format json
mcpdo @demo-http tools/call lookup_zip zip:=00501 includeMeta:=true --format json

# Disconnect and stop the private daemon
mcpdo disconnect demo-http --plain
mcpdo daemon stop --plain
```

Running the full workflow on a headless Ubuntu host exposed four practical boundaries worth knowing upfront:

1. **Do not expect single-digit millisecond RPC from `mcpdo`**: Invoking the locally installed binary directly (without `npx` overhead) against a lightweight Node HTTP server took ~`510ms` per `mcpdo @demo-http tools/call` versus ~`771ms` for cold `--cli`, because each invocation still boots a Node CLI process to talk to the daemon. `mcpdo` pays off on heavy stdio servers (Python, Docker, or DB pool warmups taking 2–5 seconds—similar to the heavy services tackled in [MCP Lazy-Loading Proxy & Chrome Tab Groups](/en/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)) or stateful debugging with resource subscriptions and interactive elicitations.
2. **`MCP_INSPECTOR_SECRET_STORE=memory` breaks `mcpdo` OAuth on headless Linux**: Without `libsecret` or GNOME Keyring, Inspector falls back to plaintext `~/.mcp-inspector/secrets.json` (`0600`) for OAuth tokens and stdio `env` values. Setting `memory` is ideal for one-shot `--cli` CI jobs, but under `mcpdo` it triggers a live warning: the daemon and the OAuth sign-in helper are separate processes, so in-memory tokens cannot cross process boundaries and token refresh fails. On headless hosts needing OAuth, use `file` with `MCP_INSPECTOR_SECRET_KEY_FILE` (AES-256-GCM encryption) or configure a `keyring` service.
3. **Static headers are never moved to the secret store**: While OAuth tokens and stdio `env` entries are isolated into the secret store, static `headers` in `mcp.json` remain plaintext on disk. Always inject API keys via `--header` from CI secrets instead of committing static tokens.
4. **Watch the Node engine floor and `mcpdo connect` option names**: `v2.21.0` requires Node `^22.23.4 || ^24.22.1 || >=26.12.1`, so older Ubuntu default Node releases fail immediately. Also, naming a connection requires `--connection <name>` (or `--conn`)—there is no `--name` or `--as` flag—and when connecting to a stdio target that uses `--` for server args, keep `--connection` before `--`.

For an occasional spot check, the Web UI is plenty. Once an MCP server is shared across a team and iterated on continuously, wiring `--cli` with `--strict`, smoke tests, and `--load` into CI catches regressions far faster than manually chatting with an agent after every edit.
