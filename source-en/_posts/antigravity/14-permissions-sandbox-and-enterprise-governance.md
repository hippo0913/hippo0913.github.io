---
title: "Permissions Engine, OS Terminal Sandbox & Enterprise Policy Governance"
date: 2026-11-28 19:50:00
updated: 2026-11-28 19:50:00
tags:
  - Antigravity
  - Gemini
  - Engineering
categories:
  - Antigravity
series: antigravity
series_index: 14
description: "Deep dive into Google Antigravity's Deny > Ask > Allow permission rule tree, four execution presets, real-world OS terminal sandbox pitfalls across Linux/macOS/Windows, and enterprise governance via Gemini Enterprise and MDM-deployed admin_settings.json."
cover: /img/antigravity/14-permissions-sandbox-cover.webp
---

In [Part 5](/en/2026/11/28/antigravity/05-rules-agents-md-and-budget/), we covered `AGENTS.md` and `.agents/rules/`, and in [Part 7](/en/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/), we wired up `PreToolUse` hooks to run custom interception scripts. After those two posts went live, a reader asked a very practical question: if your Rules already state "never delete files, never read secrets" and you add a Hook script on top, isn't that safe enough?

My answer from hands-on use is direct: no—and never bet security on prompts.

Rules are soft constraints written for the model. Once context stretches out, multi-step reasoning drifts, or an external web page slips in a prompt injection, the model can still ignore them. Hooks do enforce deterministic blocking, but they are only as solid as the regexes and checks you write—and they cannot stop an otherwise legitimate build command from quietly reading credentials in your home directory or sending outbound traffic in the background.

What actually prevents accidental deletions, credential leaks, and unauthorized network calls at the last line of defense is Google Antigravity's built-in three-layer hard isolation stack: the permissions engine, the OS-level terminal sandbox, and enterprise policy ceilings. This post breaks down the rule hierarchy across those three layers, five real-world Linux sandbox pitfalls I hit locally, and how organizations enforce baselines via MDM-deployed `admin_settings.json`.

<!-- more -->

## 1. How the Three Layers of Defense Work Together

Start by separating what each layer owns, so you stop stuffing security policies into `AGENTS.md`—or turning off the entire sandbox the first time it blocks a command:

| Defense Layer | Mechanism | What It Governs | Bypass Resistance |
| :--- | :--- | :--- | :--- |
| Rules & Prompts | Soft constraints (context instructions) | Code style, directory conventions, collaboration workflow | Breaks down on model drift or context truncation |
| `PreToolUse` Hooks | Deterministic script interception | Custom business validation, dirty-commit checks, sensitive pattern filtering | Limited by script coverage; cannot restrict child-process network calls |
| Permissions Engine + OS Sandbox + Enterprise Baseline | Runtime + kernel-level hard isolation | Resource-level authorization, filesystem/network isolation, org-wide ceilings | Enforced by permission precedence and OS isolation; local settings cannot exceed enterprise ceilings |

In daily work, these layers do not replace each other—they execute in series. The flowchart below traces the full decision chain for a single tool call from invocation to execution:

{% mermaid %}
flowchart TD
    A["Agent initiates tool call"] --> B{"Enterprise admin_settings.json baseline check"}
    B -->|"Exceeds enterprise ceiling"| X1["Blocked immediately (cannot be overridden locally)"]
    B -->|"Within enterprise baseline"| C{"PreToolUse Hook check"}
    C -->|"Hook returns deny"| X2["Blocked by script rule"]
    C -->|"Hook allows / force_ask / overwrite args"| D{"Permissions Engine (Deny > Ask > Allow)"}
    D -->|"Matches Deny at any layer"| X3["Hard deny immediately (overrides Ask/Allow)"]
    D -->|"Requires approval or Hook triggers force_ask"| F{"User approves?"}
    F -->|"Denied"| X4["Execution canceled"]
    F -->|"Approved / Matches Always Allow"| G["Execute inside OS terminal sandbox"]
    D -->|"Matches Allow or auto-allowed in sandbox"| G
    G -->|"Succeeds in sandbox"| OK["Return execution result"]
    G -->|"Blocked by offline policy or out-of-workspace path"| H["Try a pure-sandbox command first; if host access is required, split the chain and approve individually"]
{% endmermaid %}

## 2. Unified Permissions Engine: Rule Tree & Four Execution Presets

Antigravity does not govern terminal commands alone. It maps every capability an agent can invoke into six controlled resource targets:

- `command(<prefix>)`: terminal commands and subcommand prefixes, such as `command(git status)` or `command(rm -rf)`
- `read_file(<path>)`: file read paths
- `write_file(<path>)`: file creation, modification, or write paths
- `mcp(<server>/<tool>)`: MCP servers and individual tools, such as `mcp(jira-internal/jira_get_issue)`
- `read_url(<domain>)`: read-only fetches from a specific domain
- `execute_url(<domain>)`: interactive or write actions on a target domain (such as browser automation)

### The Ironclad Precedence Rule: `Deny > Ask > Allow`

The entire permissions engine follows one precedence rule you must keep in mind: **Deny always beats Ask, and Ask always beats Allow**.

If a `Deny` rule (or an entry in the Command Denylist) exists at any layer—global settings, project settings, or the enterprise baseline—the system hard-blocks the call immediately. It does not matter if another layer configures `Allow`, or if you switched to a more permissive execution preset.

Sensitive paths such as `~/.ssh` and `.env` are protected by default. In the Antigravity 2.0 desktop app's Settings, you can also configure **Non-Workspace File Access** and **Internet Access Policy** independently as `allow`, `ask`, or `deny`, maintain dedicated Command Allowlists/Denylists and Browser Allowlists, and apply fine-grained overrides per repository via **Project-Level Settings**.

### Comparing the Four Official Execution Presets

When choosing an execution policy in Settings or via CLI flags, the UI presets map directly to four underlying modes. Here is how they compare by risk profile and use case:

| UI Preset | Policy Value / CLI Flag | Default Behavior | Best For |
| :--- | :--- | :--- | :--- |
| Default | `proceed-in-sandbox` | Auto-allows safe operations inside the sandbox; prompts immediately when leaving the sandbox (network calls, out-of-workspace writes, high-risk commands) | Recommended default for everyday local development |
| Auto | `auto` | Evaluates safe, reversible commands outside the sandbox and allows them automatically; still blocks high-risk actions | Trusted local repos requiring frequent cross-tool integration |
| Request Review | `request-review` / `strict` | Disables sandbox auto-allow or prompts for human confirmation on every action for full auditability | High-sensitivity production repos, core configs, or compliance-audited projects |
| Turbo | `always-proceed` / `--dangerously-skip-permissions` | Skips human confirmation and executes directly | Ephemeral isolated containers or CI batch runs only; never leave enabled on a host workstation |

{% note warning %}
Never treat Turbo mode or `--dangerously-skip-permissions` as a daily productivity toggle. Once enabled, accidental deletions, home-directory edits, or commands triggered by prompt injection land directly on your host machine. Default (`proceed-in-sandbox`) already runs smoothly for everyday work: reading code, running unit tests, and building inside the sandbox happen with zero interruptions, prompting you only when a command genuinely crosses the boundary.
{% endnote %}

### Why Always Allow Sometimes Doesn't Stick

Anyone who uses Antigravity for more than a few days hits this question: "I clicked *Always Allow* last time—why is it prompting me again for a nearly identical command?"

The reason is how approval generalization works. When you approve a command with *Always Allow*, the engine generalizes by **binary name + subcommand prefix**. Approve `git status`, and future calls like `git status -sb` or `git status source/` pass automatically; approve `blaze build`, and subsequent builds sharing that prefix stop prompting.

To prevent shell-injection bypasses, however, prefix matching is immediately disabled—falling back to exact full-string matching—whenever a command contains any of these five shell constructs:

1. Command substitution: such as `$(date +%F)` or backticks
2. Variable expansion: such as `$HOME` or `${BRANCH}`
3. Wrapper or eval binaries: `env`, `sudo`, `timeout`, `xargs`, `eval`
4. Shell backgrounding `&` (use the tool's native background task runner instead of trailing `&`)
5. Brace expansion `{a,b}` and unnecessary quoting or escaping

This explains why I explicitly require plain, literal commands in project `AGENTS.md` files and custom Skills: invoke the target binary directly, write out literal paths and flags, and avoid nested `xargs` or `$(...)` chains. It is safer—and saves you from clicking an approval dialog every two minutes.

![Antigravity permissions engine rule tree, OS terminal sandbox, and enterprise governance hierarchy](/img/antigravity/14-permissions-sandbox-map.webp)

## 3. OS-Level Terminal Sandbox: Cross-Platform Internals & Linux Pitfalls

The permissions engine decides *whether a command is allowed to run*; the OS-level terminal sandbox enforces *what the process can touch once it starts*. Even if a build script or third-party npm package tries to do something shady mid-run, the OS kernel keeps it pinned inside the boundary.

### Cross-Platform Isolation Primitives

| OS | Underlying Isolation Primitive | Default Boundary & Behavior |
| :--- | :--- | :--- |
| Linux | Kernel Namespaces (mount / network / PID isolation) | Read/write access to the active workspace, artifact/scratch directories, and `/tmp`; read-only access to standard system binaries; outbound network blocked by default |
| macOS | `sandbox-exec` (Seatbelt profiles) | Enforces strict filesystem path and network restrictions via Seatbelt profiles |
| Windows | Isolated process environment & restricted tokens | Restricts child-process filesystem writes and privileged actions via restricted tokens and process isolation |

Across all three operating systems, the default sandbox boundary follows the same model: allow the current workspace, artifact/scratch directories, standard system binaries, and `/tmp`; block all outbound network traffic and any file reads or writes outside the workspace.

From the CLI, two flags are especially handy for enforcing or testing sandbox configurations:

```bash
# Force-enable the terminal sandbox when launching the CLI
agy --sandbox

# Override settings for the current session without modifying local settings.json
agy --settings ./strict-sandbox-settings.json
```

### Five High-Frequency Linux Sandbox Pitfalls Observed Locally

While writing this Antigravity series, I ran builds, diagram rendering, and Git commits inside the Linux sandbox the entire time, hitting five common blocks firsthand. Once you inspect the actual errors and fixes, you will see that more than half of them require zero sandbox bypasses.

#### Pitfall 1: `git commit` Fails with "Read-only file system" and `git push` Fails DNS Resolution

Running `git add` or `git commit` inside the sandbox often produces:

```text
fatal: Unable to create '.git/index.lock': Read-only file system
```

And running `git push` fails immediately with a network error:

```text
ssh: Could not resolve hostname github.com: Temporary failure in name resolution
```

Git is not broken—the sandbox mount policy marks `.git` lock creation read-only and cuts off outbound networking. The right response is not moving your entire workflow outside the sandbox. Keep all code edits, checks, and static builds inside the sandbox, and approve only the final Git commit/push commands individually.

#### Pitfall 2: `yarn build` Hits `EACCES` Reading `~/.yarnrc`—No Sandbox Bypass Needed

Running `yarn build` inside the blog repository immediately throws:

```text
error An unexpected error occurred: "EACCES: permission denied, open '/home/user/.yarnrc'".
```

On startup, `yarn` tries to read `~/.yarnrc` outside the workspace. Many developers instinctively bypass the sandbox for the whole command here, when there is no reason to—under the hood, the script just invokes Hexo. Call the local binary directly instead:

```bash
./node_modules/.bin/hexo generate
```

It never touches the home directory, never needs the network, and finishes inside the sandbox in milliseconds.

#### Pitfall 3: Puppeteer 2x PNG Rendering Fails with `crashpad` Missing `--database`

When rendering dark-mode 2x PNG diagrams via Puppeteer and headless Chromium, the process crashed inside the sandbox:

```text
chrome_crashpad_handler: --database is required
```

Same root cause: Chromium's crashpad handler and config layer try to write under `~/.config` in the home directory, which the sandbox blocks. Again, you do not need to disable the sandbox—point the writable config directory at `/tmp` (which the sandbox allows) and pass the cache path explicitly:

```bash
PUPPETEER_CACHE_DIR=/home/user/.cache/puppeteer \
XDG_CONFIG_HOME=/tmp/pptr-home \
node render.js
```

With those environment variables set, headless browser rendering completes cleanly inside the sandbox without touching a single file in your home directory.

#### Pitfall 4: `gh` CLI and `agy` Subcommands Fail to Access Host Credentials

Two categories of commands genuinely require host state or network access:

- Running `gh run list` or `gh pr view` fails to read `~/.config/gh/hosts.yml` and asks you to run `gh auth login`.
- Running `agy models` or `agy agent` attempts to update `~/.gemini/antigravity-cli/installation_id` and hits `read-only file system`.

When a command truly needs host credentials or network access, stick to the **split-chain minimal elevation principle**:

```bash
# Anti-pattern: chaining with && bypasses the sandbox for the entire build script too
yarn build && git add . && git commit -m "post" && git push origin main

# Recommended: keep build and rendering sandboxed, elevate only individual commands
./node_modules/.bin/hexo generate        # Runs inside the sandbox
git push origin main                     # Request approval for this command only
gh run list --limit 3                    # Request approval for this command only
```

Do not skip splitting the chain out of convenience. Bundling "prepare + build + push" into a single unsandboxed command hands full host access to third-party build scripts and `postinstall` hooks. Split them apart, and 95% of your workflow runs automatically inside the sandbox while you approve only one short, literal command at the end.

#### Pitfall 5: Using `/**` Globs in `permissions.deny` `read_file(...)` Breaks Sandbox Startup

If you enable `enableTerminalSandbox: true` and carry over Claude Code or glob habits into `~/.gemini/antigravity-cli/settings.json` to block a sensitive directory:

```json
{
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh/**)"
    ]
  }
}
```

Sandbox initialization does not support globs when translating `deny` paths into kernel mount/access policies. It throws `sandbox configuration error: deny ...: globs not supported.` and **prevents every sandboxed command from starting**. Pass the exact directory path without the trailing `/**`:

```json
{
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh)"
    ]
  }
}
```

I also flagged this trap in [Part 2 on daily CLI workflows](/en/2026/11/28/antigravity/02-agy-cli-daily-workflow/) and [Engineering in Practice #1](/en/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)—check for it first whenever you configure a new sandbox profile.

![Real-world Linux sandbox blocks vs. command-chain splitting for minimal privilege elevation](/img/antigravity/14-sandbox-policy-demo.webp)

## 4. Enterprise Governance: Gemini Enterprise & MDM-Deployed `admin_settings.json`

An individual developer can rely on the Default preset and a local sandbox. Across an engineering org of dozens or thousands of developers, however, verbal reminders to "keep the sandbox on and don't install random plugins" will not prevent mistakes.

For enterprise compliance, administrators can push a root-owned, system-level `admin_settings.json` file to managed workstations using the Gemini Enterprise Admin Console or standard MDM tools (such as Jamf, Intune, or Fleet).

### System Deployment Paths Across Platforms

| OS | System Path for `admin_settings.json` | Required Permissions |
| :--- | :--- | :--- |
| macOS | `/Library/Application Support/Antigravity/admin_settings.json` | Owned by `root`, read-only for standard users |
| Linux | `/etc/antigravity/admin_settings.json` | Owned by `root`, read-only for standard users |
| Windows | `%ProgramData%\Antigravity\admin_settings.json` | Administrator write access, read-only for standard users |

### Three-Tier Policy Precedence Chain

Once deployed, the Antigravity runtime merges configuration strictly in this order of precedence:

1. `admin_settings.json` (root-owned enterprise baseline, highest priority)
2. Project-Level Settings (per-repository overrides)
3. User Global Settings (desktop global settings or `~/.gemini/antigravity-cli/settings.json`)

Any hard limit set by administrators in `admin_settings.json` holds regardless of what a user edits locally, toggles in the desktop UI, or passes via CLI override flags.

### Five Core Controls Enterprises Can Enforce

To meet common security and audit requirements, organizations typically lock down five boundaries:

1. **Cap execution modes and permissions**: Set the highest permitted auto-execution level and disable Turbo mode and `--dangerously-skip-permissions` outright, preventing developers from running production workstations without guardrails.
2. **Mandate Terminal Sandbox and lock out-of-workspace access**: Prevent users from disabling the sandbox and lock Non-Workspace File Access to `deny` or `ask`, blocking agents from scanning across repositories or reading local secrets.
3. **Disable Remote Control tunnels**: For financial, government, or restricted intranet environments, shut off remote control relays completely to enforce data-residency boundaries.
4. **Restrict approved models and enforce a private API gateway**: Limit usage to security-reviewed Gemini model versions and route all traffic through a centralized enterprise gateway for auditing and redaction.
5. **Govern Marketplace and third-party plugin allowlists**: Control where plugins and MCP servers can be installed from, blocking unaudited external plugins or third-party MCP endpoints to close supply-chain attack vectors.

{% note info %}
If your team has not rolled out full Gemini Enterprise yet, bridge the gap with repository-level rules, shared team baseline configs, and CI checks: maintain a shared Command Denylist for destructive commands, lock down sensitive directory reads, and transition to MDM-managed `admin_settings.json` once your fleet grows.
{% endnote %}

## 5. Five Most Common Permissions & Sandbox Pitfalls

Before rolling this out across a team, run through these five common mistakes:

1. **Disabling the sandbox globally or turning on `--dangerously-skip-permissions` at the first error.** Issues like `yarn` reading `~/.yarnrc` or Puppeteer failing on crashpad's `--database` flag are fixed cleanly inside the sandbox by calling local binaries directly or pointing `XDG_CONFIG_HOME` to `/tmp`—no need to tear down the walls.
2. **Chaining build commands and `git push` with `&&` and elevating the whole line.** Approving that chain grants full host privileges to the entire build script before `git push` even runs, defeating the purpose of the sandbox.
3. **Forgetting `Deny > Ask > Allow`.** Adding an Allowlist entry and wondering why the command is still rejected wastes time. Debug from the top down instead: check enterprise `admin_settings.json` first, then project-level and global Deny rules / Denylists.
4. **Writing clever one-liners full of `$(...)`, `$VAR`, `env`, or `xargs`.** Those constructs intentionally disable prefix matching to block injection, forcing repeated approval prompts and making *Always Allow* look broken.
5. **Skipping team-wide policy baselines.** Without a shared baseline, a new teammate can commit plugins containing plaintext credentials or overly permissive network settings. Lock default permission presets, plugin allowlists, and outbound policies into project settings or `admin_settings.json` for core repositories.

---

## Series Navigation

- Index: [Google Antigravity (AGY) Field Guide · Series Index](/en/2026/11/28/antigravity/antigravity-series-index/)
- Previous: [Antigravity IDE, Editor Extensions & Browser Automation](/en/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
- Next: [Python SDK Development & Complete Claude Code Migration Guide](/en/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)
