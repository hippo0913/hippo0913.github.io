---
title: "Project-Level .agent/ Isolation, Dual-Protocol Hooks & Read-Only DB/Redis Plugins"
date: 2026-11-28 17:45:00
updated: 2026-11-28 17:45:00
tags:
  - Antigravity
  - Gemini
  - Engineering
categories:
  - Antigravity
series: antigravity-advanced
series_index: 3
description: "Production engineering setup for multi-AI-tool repositories: isolate .agent/ with zero cross-tool dependencies, write escape-proof dual-protocol Hooks using static lexing, heredoc parsing, and Python AST, and build a local K3s read-only PostgreSQL/Redis MCP plugin that keeps credentials out of Git, ps aux, and stderr."
cover: /img/antigravity/adv-03-cover.webp
---

The first two posts focused on user-level ergonomics on your own machine without touching any application repository. The moment you bring `agy` into a shared multi-developer codebase, a completely different class of problems shows up:

1. **Multi-tool coexistence leads to cross-contamination**: Inside the same repository, some teammates use Cursor, some use Codex, some use Claude Code, and I use AGY. If I take a shortcut and let `.agent/` call scripts inside `.codex/` or `.claude/`, AGY breaks the day a teammate refactors their directory layout—and I have no business modifying directories other people maintain.
2. **Written rules alone do not hold**: `AGENTS.md` can state plainly, "Never run `go test` or `pnpm dev` on the host; execute inside local K3s Pods" and "No Docker outside docs." Once the context window grows long, the model still casually runs `go test ./...` or wraps commands in `bash -c` or `python -c` to slip past naive checks.
3. **Local DB access needs convenience without risking data loss or secret leaks**: Letting an agent query PostgreSQL and Redis in local K3s saves massive debugging time. Hardcoding connection strings with passwords into CLI arguments or config files, however, means you cannot commit the config to Git—and still risks leaking passwords straight into `ps aux` and `stderr` logs.

Drawing from a real Go + Vue + K3s microservice repository (with the repository name and environment variable prefix sanitized to `app-cloud` and `APP_*`), this post breaks down three concrete defenses: **directory isolation**, **escape-proof dual-protocol Hooks**, and a **local read-only DB/Redis MCP plugin**.

<!-- more -->

![Project-level .agent/ isolation, escape-proof Hooks, and local read-only DB/Redis plugin](/img/antigravity/adv-03-project-defense-architecture.webp)

---

## 1. Multi-Tool Coexistence: Drawing a Hard Line Between `.agent/` and Shared `scripts/`

When multiple AI tool directories live side by side at the repository root, only one boundary holds up over time: **each tool owns its private adapter directory, while every deterministic engineering script lives under the repo-root `scripts/` directory**.

```text
app-cloud/
├── AGENTS.md                       # Shared repository instructions
├── scripts/                        # Deterministic engineering scripts shared by all tools
│   ├── dev-runtime.py              # Run build/lint/test uniformly inside local K3s Pods
│   ├── k8s-local-host.py           # Resolve the host physical NIC LAN IP
│   ├── hook-command-policy.py      # Dual-protocol (--protocol codex|agy) host-build blocker
│   └── hook-docs-sidebar.py        # Dual-protocol incremental docs sidebar sync by path hash
├── .agent/                         # AGY-only; zero dependency on .codex or .claude
│   ├── hooks.json                  # Wires repo-root scripts/hook-*.py --protocol agy
│   ├── rules/
│   │   ├── agy-workspace.md        # trigger: always_on; isolation boundaries & skill routing
│   │   └── auto-lint-after-edit.md # trigger: always_on; serial post-edit lint gate
│   ├── skills/                     # Project-specific skills (proj-review / proj-jira, etc.)
│   └── plugins/
│       └── local-k3s-mcp/          # Project-level read-only PG / Redis MCP plugin
├── .codex/                         # Maintained by teammates; AGY must never read or edit
├── .claude/                        # Maintained by teammates; AGY must never read or edit
└── .cursor/                        # Maintained by teammates; AGY must never read or edit
```

### 1. Pin Isolation Boundaries in Context with `trigger: always_on`

`.agent/rules/agy-workspace.md` skips the fluff and pins five hard boundaries:

```markdown
---
trigger: always_on
description: Project-level Antigravity (AGY) isolation boundaries and local runtime constraints
---

# AGY Project Isolation & Runtime Rules

1. **Zero dependency on Codex / Claude**:
   - Maintain AGY-specific rules, skills, Hooks, and plugins strictly under `.agent/`, and invoke shared scripts from `scripts/`.
   - Never read, depend on, or reference any script, Hook, skill, or artifact inside `.codex/` or `.claude/`.
   - Never modify teammate-maintained `.codex/`, `.claude/`, or `.cursor/` directories.
2. **Local runtime environment (K3s first; docs Docker exception only)**:
   - Run all service builds, linters, and tests inside K3s Pods via `python3 scripts/dev-runtime.py exec <service> ...`; Docker/Compose is prohibited outside docs tasks.
3. **Project skills take precedence over global generic skills**:
   - Prefer project skill `proj-review` over global `code-review` for code reviews.
   - Prefer project skill `proj-jira` over global `git-commit` for commits and MRs, following repo commit conventions.
4. **Project-level MCP (`local-k3s-mcp`) boundaries**:
   - `local-k3s-mcp_db` enforces read-only queries capped at 100 rows; `local-k3s-mcp_redis` defaults to read-only lookups (`get`, `list`).
5. **Sandbox-friendly command shape**:
   - Keep a fixed literal prefix (such as `python3 scripts/dev-runtime.py exec ...`) and avoid unnecessary `$()`, shell variable expansions, or wrappers so sandbox approval prefixes stay reusable and avoid repeated prompts.
```

### 2. Run Serial Lint Immediately After Edits (`auto-lint-after-edit.md`)

Another high-leverage rule is `.agent/rules/auto-lint-after-edit.md` (also `trigger: always_on`). Previously, the fastest way an agent could peg CPU and memory on a devbox was spawning parallel `golangci-lint` processes—or running frontend linters with `--fix` and reformatting unrelated files. Hardcoding serial flags and banning `--fix` directly in the rule eliminates both:

- **Go backend**: `python3 scripts/dev-runtime.py exec api-service-dev env GOMAXPROCS=1 GOFLAGS=-p=1 golangci-lint run --concurrency=1 <affected-package-paths>`
- **Frontend (Vue / TS / CSS)**: `python3 scripts/dev-runtime.py exec web-dev sh -ec 'npx oxlint <files...> && npx eslint <files...> && npx stylelint <style-or-vue-files...>'` (`--fix` explicitly prohibited)

---

## 2. Escape-Proof Static Analysis Hooks: Move Beyond `if "docker" in cmd`

Rule files are soft guardrails. Hard red lines belong in deterministic `PreToolUse` and `PostToolUse` Hooks.

Most first-draft Hooks start with `if "docker" in command: deny`. Within two days, that fails from both sides:
- **False positives on routine work**: `git commit -m "fix docker docs"`, `rg "docker" README.md`, or writing documentation inside a heredoc gets blocked immediately.
- **Trivial bypasses**: `env -S "docker ps"`, `timeout 5 docker build .`, `sh -c "go test ./..."`, `$(go build)`, and `python3 -c 'import subprocess; subprocess.run(["docker", "ps"])'` all walk right past it.

In both my user-level Hook (`~/.gemini/config/hooks/deny-docker-agy.py`) and project-level Hook (`scripts/hook-command-policy.py`), I replaced regex matching with a **pure static analyzer that never executes untrusted input**:

{% mermaid %}
flowchart TD
    CMD["Raw CommandLine"] --> HD["strip_heredocs()<br/>Strip quoted heredocs"]
    HD --> SUB["substitutions()<br/>Extract $(...) & backticks"]
    SUB --> LEX["shlex lexical split"]
    LEX --> WRAP{"Wrapper / interpreter?"}
    WRAP -- "env / sudo / xargs / sh -c" --> REC["Unwrap & recurse inspect"]
    WRAP -- "python -c / stdin" --> AST["ast.parse literal cmds"]
    WRAP -- "Normal cmd" --> RULE{"Matches deny policy?"}
    AST --> RULE
    RULE -- "Yes" --> DENY["decision: deny"]
    RULE -- "No" --> ALLOW["decision: allow"]
{% endmermaid %}

### 1. Two Hardened Details in the User-Level Docker Firewall (`deny-docker-agy.py`)

This 359-line script blocks all non-docs Docker/Compose invocations globally while keeping a narrow allowlist for the `docs-dev` documentation container. Its two most reusable mechanisms are **static Python AST inspection** and **quote-aware multi-line heredoc stripping**:

```python
EXEC_SINKS = {"run", "Popen", "call", "check_call", "check_output", "system", "popen", "execv", "execvp"}


def python_commands(source):
    """Recognize common literal subprocess/os calls without running Python code."""
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return
    values = {}

    def literal(node):
        if isinstance(node, ast.Name):
            return values[node.id]
        if isinstance(node, (ast.List, ast.Tuple)):
            return [literal(item) for item in node.elts]
        if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Add):
            return literal(node.left) + literal(node.right)
        if isinstance(node, ast.JoinedStr):
            parts = []
            for part in node.values:
                if isinstance(part, ast.Constant) and isinstance(part.value, str):
                    parts.append(part.value)
                elif isinstance(part, ast.FormattedValue) and part.conversion == -1 and part.format_spec is None:
                    val = literal(part.value)
                    if not isinstance(val, str):
                        raise ValueError("Non-string f-string value in command")
                    parts.append(val)
                else:
                    raise ValueError("Unsupported f-string expression in command")
            return "".join(parts)
        return ast.literal_eval(node)

    for node in ast.walk(tree):
        if isinstance(node, ast.Assign):
            try:
                assigned = literal(node.value)
            except (ValueError, TypeError, KeyError):
                for target in node.targets:
                    if isinstance(target, ast.Name):
                        values.pop(target.id, None)
                continue
            for target in node.targets:
                if isinstance(target, ast.Name):
                    values[target.id] = assigned
            continue
        if not isinstance(node, ast.Call):
            continue
        name = node.func.attr if isinstance(node.func, ast.Attribute) else ""
        if name not in EXEC_SINKS:
            continue
        if any(kw.arg is None for kw in node.keywords):
            raise ValueError(f"Unresolvable **kwargs passed to {name}()")
        argument = node.args[0] if node.args else next(
            (kw.value for kw in node.keywords if kw.arg in {"args", "command", "cmd"}),
            None,
        )
        if argument is None:
            continue
        try:
            command = literal(argument)
        except (ValueError, TypeError, KeyError) as exc:
            raise ValueError(f"Unresolvable dynamic command argument in {name}()") from exc
        if isinstance(command, str):
            inspect(command)
        elif isinstance(command, list) and all(isinstance(value, str) for value in command):
            segment(command)
        else:
            raise ValueError(f"Unsupported command argument type in {name}()")
```

Even if someone writes:

```bash
python3 -c 'cmd = ["doc" + "ker", "ps"]; import subprocess; subprocess.run(cmd)'
```

Without executing a single line of Python, `literal()` resolves variable assignments, string concatenation, and static f-strings before handing the result to `inspect()` or `segment()`. If an execution sink receives dynamic arguments it cannot resolve statically (such as environment lookups or `*args`/`**kwargs`), it raises `ValueError` to fail closed instead of sharing `except: continue` with `ast.Assign`. Meanwhile, mentioning `docker` inside `cat <<'EOF' > doc.md` is still stripped by `strip_heredocs()` with zero false positives.

### 2. One Project Script, Dual-Protocol Support (`--protocol codex | agy`)

Teammates running Codex and my own AGY sessions expect different `PreToolUse` / `PostToolUse` JSON schemas and exit-code contracts, even though the underlying policy logic is 100% identical. Instead of duplicating scripts and watching them drift apart, `scripts/hook-*.py` accepts a `--protocol` flag.

Core protocol differences side by side:

| Dimension | Codex / Claude Style | Antigravity (`--protocol agy`) |
| :--- | :--- | :--- |
| Event name field | `hook_event_name` | `hookEventName` |
| Tool name & args | `tool_name` / `tool_input.command` | `toolCall.name` / `toolCall.args.CommandLine` |
| `PreToolUse` allow | Exit code `0` | stdout `{"decision": "allow"}` + exit code `0` |
| `PreToolUse` deny | Error message on `stderr` + exit code `2` | stdout `{"decision": "deny", "reason": "..."}` + exit code `0` |
| `PostToolUse` success | Optional `{"systemMessage": "..."}` | stdout `{}` |

`.agent/hooks.json` wires directly into the repo-root scripts by passing `--protocol agy`:

```json
{
  "no-host-compile": {
    "PreToolUse": [
      {
        "matcher": "run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 -B ../scripts/hook-command-policy.py --protocol agy",
            "timeout": 10
          }
        ]
      }
    ]
  },
  "update-docs-sidebar": {
    "PostToolUse": [
      {
        "matcher": "write_file|edit_file|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 -B ../scripts/hook-docs-sidebar.py --protocol agy",
            "timeout": 60
          }
        ]
      }
    ]
  }
}
```

{% note info %}
Note the `-B` flag (disabling `__pycache__` generation) and the relative path `../scripts/...`. Pay attention to the working-directory base when AGY executes `.agent/hooks.json`, and pass `-B` so Python never drops untracked `.pyc` files inside `scripts/`.
{% endnote %}

The dual-protocol entry point in `scripts/hook-command-policy.py` stays under 30 lines:

```python
def extract_command(payload, protocol):
    if not isinstance(payload, dict):
        raise ValueError("Hook input must be a JSON object.")
    if protocol == "agy":
        args = payload.get("toolCall", {}).get("args", {})
        command = args.get("CommandLine") if isinstance(args, dict) else None
    else:
        tool_input = payload.get("tool_input")
        command = tool_input.get("command") if isinstance(tool_input, dict) else None
    if not isinstance(command, str):
        raise ValueError("Unable to parse command hook input; denying by default.")
    return command


def run_protocol(protocol):
    try:
        payload = json.load(sys.stdin)
        command = extract_command(payload, protocol)
        inspect(command)
        if protocol == "agy":
            print(json.dumps({"decision": "allow"}, ensure_ascii=False))
        return 0
    except (ValueError, TypeError, AttributeError) as exc:
        if protocol == "agy":
            print(json.dumps({"decision": "deny", "reason": str(exc)}, ensure_ascii=False))
            return 0
        print(str(exc), file=sys.stderr)
        return 2
```

### 3. Incremental `PostToolUse` Docs Sidebar Sync via Path Fingerprints (`hook-docs-sidebar.py`)

Our docs site uses VitePress. Adding, deleting, or renaming any `docs/**/*.md` file requires regenerating the sidebar, whereas **editing the body of an existing Markdown file never changes the sidebar**. Triggering the containerized `gen-sidebar.ts` generator on every single doc edit would make writing documentation unbearably sluggish.

`scripts/hook-docs-sidebar.py` cuts the overhead to near zero with four layers of filtering:

1. **Fast tool pre-filter**: Under AGY, `edit_file` modifies content rather than filenames and immediately returns `{}`; `write_file` only proceeds for `.md` paths; `run_command` skips simple read-only commands (`rg`, `cat`, `ls`, `git status/diff/log`, etc.), while conservatively falling through to a filesystem check whenever a command contains `; | & > < $` or `rg --pre`.
2. **Worktree boundary validation**: Calls `git worktree list --porcelain -z` to verify `cwd` belongs to the repository or a registered worktree before running any sync.
3. **SHA-256 fingerprint over sorted relative paths**: Hashes only the sorted list of `.md` relative paths under `docs/` (without reading a single byte of file content) and compares it against `tmp/app-docs-sidebar/state.json`. Renaming a file changes the hash even when the file count stays constant; editing body text leaves the hash identical and exits in milliseconds.
4. **Exclusive file lock + no state advancement on failure**: Serializes concurrent writes with `fcntl.flock`, re-hashes after generation to catch mid-sync edits, and leaves the previous fingerprint untouched on failure so the next operation retries automatically.

Core implementation:

```python
def fingerprint(root):
    """Hash only sorted relative file paths so renames are detected even with unchanged file counts."""
    entries = []
    for directory, dirs, files in os.walk(root / "docs", followlinks=False):
        base = Path(directory)
        dirs[:] = sorted(
            d for d in dirs
            if not d.startswith((".", "_")) and d != "node_modules" and not (base / d).is_symlink()
        )
        for name in files:
            if name.endswith(".md"):
                entries.append(str((base / name).relative_to(root)))
    return hashlib.sha256(json.dumps(sorted(entries), ensure_ascii=False).encode()).hexdigest()


def synchronize(root, runner_root=None):
    runner_root = root if runner_root is None else runner_root
    cache = root / Path("tmp/app-docs-sidebar")
    cache.mkdir(parents=True, exist_ok=True)
    state_path = cache / "state.json"
    with (cache / "sync.lock").open("a") as lock:
        # 5s non-blocking poll to acquire exclusive lock...
        before = fingerprint(root)
        try:
            state = json.loads(state_path.read_text())
        except (FileNotFoundError, ValueError):
            state = None
        expected = {"paths": before}
        if (root / OUTPUT).is_file() and state == expected:
            return False

        result = subprocess.run(["bash", str(runner_root / "scripts/docs-sync.sh")], cwd=root, capture_output=True, text=True, timeout=40)
        if result.returncode:
            raise RuntimeError(f"Docs generator exited with code {result.returncode}")
        if fingerprint(root) != before:
            raise RuntimeError("Docs changed during sync; retry required")

        pending = state_path.with_suffix(".tmp")
        pending.write_text(json.dumps(expected) + "\n")
        pending.replace(state_path)
        return True
```

---

## 3. Project-Level Read-Only DB & Redis MCP Plugin: Zero Credential Exposure End to End

The last recurring friction point is letting an agent inspect PostgreSQL and Redis inside local K3s.

Hardcoding database connection strings in the global `mcp_config.json` trips three landmines immediately:
1. Ports and passwords go stale the moment you switch projects or check out a new branch;
2. Plaintext passwords sitting in `mcp_config.json` or CLI arguments are trivially visible in `ps aux`;
3. Some upstream MCP servers print the connection string straight to `stderr` on startup, dumping plaintext passwords into logs.

To solve all three, I built a project-level AGY plugin under `.agent/plugins/local-k3s-mcp/` around three invariants: **pinned versions, read-only with row limits, and zero credential exposure (never in Git, never in OS argv, never on stderr)**:

{% mermaid %}
flowchart LR
    MC["mcp_config.json"] --> L["launcher.py db|redis"]
    L --> V["Verify pinned version<br/>dbhub / redis-mcp"]
    L --> C["Load LAN IP + secrets.json"]
    C -- "db" --> PG["APP_DB_DSN<br/>dbhub readonly=true"]
    C -- "redis" --> RD["APP_REDIS_URL<br/>delete env after read"]
    PG --> SIL["stderr -> /dev/null<br/>os.execvpe"]
    RD --> SIL
{% endmermaid %}

### 1. Plugin Manifest & Path Fallback (`plugin.json` + `mcp_config.json`)

`plugin.json` stays minimal:

```json
{
  "name": "local-k3s-mcp",
  "author": "Local Developer"
}
```

`mcp_config.json` uses a short POSIX shell three-tier fallback around `$PLUGIN_ROOT`, ensuring `launcher.py` resolves whether launched from the repository root or the plugin directory:

```json
{
  "mcpServers": {
    "db": {
      "command": "sh",
      "args": [
        "-c",
        "if [ -n \"${PLUGIN_ROOT:-}\" ] && [ -f \"$PLUGIN_ROOT/launcher.py\" ]; then exec python3 -B \"$PLUGIN_ROOT/launcher.py\" db; elif [ -f \"./launcher.py\" ]; then exec python3 -B ./launcher.py db; else exec python3 -B .agent/plugins/local-k3s-mcp/launcher.py db; fi"
      ]
    },
    "redis": {
      "command": "sh",
      "args": [
        "-c",
        "if [ -n \"${PLUGIN_ROOT:-}\" ] && [ -f \"$PLUGIN_ROOT/launcher.py\" ]; then exec python3 -B \"$PLUGIN_ROOT/launcher.py\" redis; elif [ -f \"./launcher.py\" ]; then exec python3 -B ./launcher.py redis; else exec python3 -B .agent/plugins/local-k3s-mcp/launcher.py redis; fi"
      ]
    }
  }
}
```

### 2. PostgreSQL: Lock Down Read-Only & Max Rows in TOML (`dbhub.toml`)

`@bytebase/dbhub` lets you declare data sources and tool permissions in a TOML file and interpolate `${APP_DB_DSN}` directly from the environment, keeping the DSN off the command line:

```toml
[[sources]]
id = "default"
dsn = "${APP_DB_DSN}"
connection_timeout = 10
query_timeout = 10

[[tools]]
name = "execute_sql"
source = "default"
readonly = true
max_rows = 100

[[tools]]
name = "search_objects"
source = "default"
```

Even if the agent forgets `LIMIT`, the query returns at most 100 rows instead of flooding the context window with hundreds of thousands of records—and any accidental `DELETE` or `UPDATE` is rejected server-side.

### 3. Redis: An 11-Line ESM Wrapper to Close the `ps aux` Leak (`mcp-redis.mjs`)

`@gongrzhe/server-redis-mcp` has an annoying constraint: it only accepts the Redis URL through CLI argument `argv[2]`. Running `node index.js redis://:secret@...` exposes the password to any local process via `ps aux`.

An 11-line Node ESM wrapper (`.agent/plugins/local-k3s-mcp/mcp-redis.mjs`) closes that hole cleanly: pass the URL through an environment variable, overwrite `process.argv` inside Node memory, immediately `delete process.env.APP_REDIS_URL`, and dynamically `import` the real entry point:

```javascript
// Upstream Redis MCP only accepts the URL via argv;
// inject it in-process and immediately delete the env var to keep secrets out of OS argv.
import { pathToFileURL } from 'node:url'

const entry = process.env.APP_REDIS_ENTRY
const url = process.env.APP_REDIS_URL
if (!entry || !url) {
  throw new Error('Launch via .agent/plugins/local-k3s-mcp/launcher.py redis')
}
process.argv = [process.execPath, entry, url]
delete process.env.APP_REDIS_URL
await import(pathToFileURL(entry).href)
```

Mutating Node's `process.argv` **never rewrites `/proc/<pid>/cmdline`**, and the environment variable is wiped from memory before upstream code even loads—leaving zero credentials visible from outside the process.

### 4. Unified Launcher: `launcher.py` (Pinned Versions + Dynamic Assembly + `fd 2` Silencing)

Finally, `.agent/plugins/local-k3s-mcp/launcher.py` ties everything together:

- Refuses on-the-fly `npx` downloads and enforces exact version pins in `~/.gemini/mcp-servers/app/node_modules/<pkg>/package.json`;
- Dynamically reads the physical NIC LAN IP (many local K3s ports bind to the LAN interface rather than `127.0.0.1`), `hostPort` values from `deploy/k8s/local/workloads.json`, and secrets from gitignored `tmp/k8s-local/secrets.json`;
- URL-encodes usernames and passwords with `urllib.parse.quote(..., safe="")` so special characters never corrupt the DSN;
- Exposes a `--check` dry-run mode to verify readiness without printing any secrets;
- Redirects `stderr` to `/dev/null` via `os.dup2(sink.fileno(), 2)` right before `os.execvpe`, sealing the last channel through which an upstream server could log a connection string.

```python
#!/usr/bin/env python3
"""Launch local K3s read-only PostgreSQL / Redis MCP servers with zero credential leaks (Git, argv, stderr)."""
import argparse, importlib.util, json, os, shutil, sys
from pathlib import Path
from urllib.parse import quote

PLUGIN_DIR = Path(__file__).resolve().parent
ROOT = PLUGIN_DIR.parents[2]
PACKAGES = {
    "db": ("@bytebase/dbhub", "1.2.1", "dist/index.js"),
    "redis": ("@gongrzhe/server-redis-mcp", "1.0.0", "build/index.js"),
}


def load_lan_address():
    spec = importlib.util.spec_from_file_location("k8s_local_host", ROOT / "scripts/k8s-local-host.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.lan_address()[1]


def load_host_port(service_name, default_port):
    workloads = json.loads((ROOT / "deploy/k8s/local/workloads.json").read_text(encoding="utf-8"))
    bindings = workloads.get("host_bindings", {}).get(service_name, [])
    return bindings[0]["hostPort"] if bindings and isinstance(bindings[0].get("hostPort"), int) else default_port


def load_secrets():
    secrets_path = ROOT / "tmp/k8s-local/secrets.json"
    if not secrets_path.is_file():
        raise ValueError("Missing local K3s secrets file tmp/k8s-local/secrets.json")
    return json.loads(secrets_path.read_text(encoding="utf-8"))


def launch_config(name):
    install_dir = Path(os.environ.get("AGY_MCP_APP_DIR") or Path.home() / ".gemini/mcp-servers/app").expanduser()
    package, version, entry = PACKAGES[name]
    package_root = install_dir / "node_modules" / package
    pkg_json = package_root / "package.json"
    if not pkg_json.is_file() or json.loads(pkg_json.read_text(encoding="utf-8")).get("version") != version:
        raise ValueError(f"Install pinned {package}@{version} under {install_dir} first")

    node = shutil.which("node")
    if not node:
        raise ValueError("Node.js is not available")

    address, secrets = load_lan_address(), load_secrets()
    env = os.environ.copy()

    if name == "db":
        port = load_host_port("postgres", 5432)
        user = quote(str(secrets["POSTGRES_USER"]), safe="")
        password = quote(str(secrets["POSTGRES_PASSWORD"]), safe="")
        database = quote(str(secrets["POSTGRES_DB"]), safe="")
        env["APP_DB_DSN"] = f"postgres://{user}:{password}@{address}:{port}/{database}?sslmode=disable"
        command = [node, str(package_root / entry), "--transport", "stdio", "--config", str(PLUGIN_DIR / "dbhub.toml")]
    else:
        port = load_host_port("redis", 6379)
        password = quote(str(secrets["REDIS_PASSWORD"]), safe="")
        env["APP_REDIS_URL"] = f"redis://:{password}@{address}:{port}"
        env["APP_REDIS_ENTRY"] = str(package_root / entry)
        command = [node, str(PLUGIN_DIR / "mcp-redis.mjs")]

    return command, env


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("server", choices=sorted(PACKAGES))
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    try:
        command, env = launch_config(args.server)
        if args.check:
            print(f"{args.server}: K3s MCP launch config ready (credentials redacted, not passed in argv)")
            return 0
        # Upstream servers may log connection strings to stderr; silence fd 2 before exec.
        with open(os.devnull, "w", encoding="utf-8") as sink:
            os.dup2(sink.fileno(), 2)
        os.execvpe(command[0], command, env)
    except (OSError, ValueError, KeyError) as error:
        print(f"{args.server}: launch config failed ({error})", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
```

---

## Full Project-Level Defense-in-Depth Checklist

Here is the complete inventory of components introduced in this post:

| File | Scope | Problem Solved |
| :--- | :---: | :--- |
| `~/.gemini/config/hooks/deny-docker-agy.py` | User-level | Static lexing + heredoc + Python AST blocking for non-docs Docker, keeping a minimal `docs-dev` allowlist |
| `.agent/rules/agy-workspace.md` | Project-level | Multi-tool directory isolation, skill routing priority, and fixed literal command prefixes for sandbox reuse |
| `.agent/rules/auto-lint-after-edit.md` | Project-level | Immediate serial post-edit linting inside K3s Pods (preventing CPU spikes and frontend `--fix` churn) |
| `.agent/hooks.json` + `scripts/hook-command-policy.py` | Dual-protocol shared | Single static analyzer supporting `--protocol codex|agy` to block host-side builds and servers |
| `scripts/hook-docs-sidebar.py` | Dual-protocol shared | SHA-256 `docs/**/*.md` path-set fingerprinting + `flock` for incremental sidebar sync with zero overhead on body edits |
| `.agent/plugins/local-k3s-mcp/*` | Project plugin | Pinned versions + physical LAN IP + TOML read-only 100-row cap + in-process Node secret erasure + `fd 2` silencing |

---

## Series Navigation

- Previous: [Lazy MCP Proxies and Chrome Session Tab Groups: On-Demand Browsers, Containers, and Automatic Tab Grouping](/en/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)
- Index: [Google Antigravity (AGY) Engineering in Practice · Series Index](/en/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Next: [Local AGY Environment Backup, Cross-Platform Porting & One-Click Bootstrap](/en/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
