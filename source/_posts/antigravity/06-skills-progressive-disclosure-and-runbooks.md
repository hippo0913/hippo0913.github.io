---
title: Skills：SKILL.md 渐进加载与自定义流程包
date: 2026-11-28 18:30:00
updated: 2026-11-28 18:30:00
tags:
  - Antigravity
  - Gemini
  - Skills 与 Plugins
categories:
  - Antigravity 实战
series: antigravity
series_index: 6
description: 拆解 Google Antigravity Skills 的渐进式披露机制、目录结构与优先级发现链路，结合本机内置 16 个 skill 与个人 skill 目录实测，手把手封装可复用的项目级流程包。
cover: /img/antigravity/06-skills-cover.webp
---

上一篇聊 Rules 时提到一条硬边界：所有常驻规则共享 20,000 Token 预算，单文件超过 24 KB 就会静默截断。写规范时我反复强调一件事：**别把发版检查、数据库迁移、故障排查这类多步骤 SOP 塞进 `AGENTS.md` 里**。

道理很直白：你平时改个页面文案，完全用不到那 200 行数据库回滚流程；但只要它躺在常驻规则里，每开一条新会话都要原封不动灌进上下文。不仅白烧预算，还会把真正要紧的编码约束稀释掉。

Antigravity 专门把这类“平时用不着、一用就是一套固定动作”的经验抽成了一个独立机制——**Skills**。这篇结合官方 `skills` / `json_configs` 手册与我本机 `agy v1.5.19` 的目录实测，把 Skills 怎么省 Token、怎么被发现、怎么写才靠谱，以及踩过的坑一次摊开讲。

<!-- more -->

![Skills 三层渐进式披露与 5 级发现优先级](/img/antigravity/06-skills-progressive-map.webp)

---

## 一、为什么 Rules 不够，非要拆出 Skills

同样是给 Agent 写 Markdown 指令，很多人刚接触 Antigravity 时会在 Rules、Skills 和 Plugins 之间犹豫：到底该建哪一种？

把它们放在同一张表里看，边界其实非常清晰：

| 类型 | 典型路径 | 加载方式 | 适用场景 |
| :--- | :--- | :--- | :--- |
| **Rules** | `AGENTS.md` / `.agents/rules/*.md` | 常驻或按路径 / 条件触发，计入 20k Rules 预算 | 随时可能踩线的约束、代码风格、模块边界 |
| **Skills** | `skills/<name>/SKILL.md` | 三层渐进披露，平时只露 1~2 行摘要，按需再读 | 多步骤操作手册（Runbook）、排障/发版/迁移流程 |
| **Plugins** | `plugins/<name>/plugin.json` | 按插件包整体启停分发 | 把关联的 Skills + Rules + Hooks + MCP 打成整包跨仓复用 |

用一句话区分 Rule 和 Skill：
- **Rule 是“规矩”**：不管你在干什么活，只要进到这个目录或动到这类文件就得守着（比如“禁止直接修改历史 migration”“默认用中文回复”）；
- **Skill 是“操作手册”**：平时收在抽屉里不占桌面，只有用户要发版、要审 PR、要做数据库迁移时，Agent 才把这本手册翻开，按步骤跑脚本、查参考表、做验收。

---

## 二、渐进式披露：几百行手册平时只占一两行

Skills 最值钱的设计叫**渐进式披露（Progressive Disclosure）**。它把一次技能调用拆成三层按需加载，而不是一股脑全塞进 System Prompt：

1. **第 1 层（常驻摘要）**：会话启动时，Antigravity 只会把每个已挂载 Skill 的 `name`、`description` 和 `SKILL.md` 绝对路径拼成简短清单放进提示词，**完全不读正文**。哪怕一个 Skill 连带参考文档有几百 KB，平时在上下文里也就占 1~2 行（大概几十个 Token）。
2. **第 2 层（按需展开）**：当你在输入框显式敲 `/<skill-name>`，或者模型比对完你的需求后觉得某个 `description` 命中了当前任务，才会主动调用 `read_file` 读取对应的 `SKILL.md` 全文。
3. **第 3 层（深层按需）**：大块的协议文档放进 `references/`，复杂命令封装进 `scripts/`，模板放进 `resources/`，参考代码放进 `examples/`。模型只有在执行到 `SKILL.md` 里具体某一步时，才会按链接去读对应的子文档或运行脚本——整份手册里没走到的分支，一个字节都不会进上下文。

拿本机 `agy v1.5.19` 内置的 `agy-customizations` 自己来做个实测（用 `wc -l -c` 量的真实字节数）：

- 平时启动只注入 `name` + `description` + 路径：**约 280 字节**；
- 命中后读取主入口 `SKILL.md`：**109 行 / 5,598 字节**；
- 它附带的 6 份细分文档（`hooks.md` 15.5 KB、`json_configs.md` 4.9 KB、`plugins.md` 4.7 KB、`mcp_servers.md` 3.4 KB、`skills.md` 2.6 KB、`rules.md` 1.8 KB）合起来足足 **32,954 字节**。

如果你只是问“怎么写一个 Skill”，模型读完 5.6 KB 的 `SKILL.md` 后，只会再去拉 2.6 KB 的 `skills.md`，压根不会碰 15.5 KB 的 `hooks.md`。平时不聊定制系统时，这 38 KB 内容只消耗 280 字节元数据——省掉超过 99% 的上下文。

整条触发与按需展开链路如下：

{% mermaid %}
flowchart TD
    U["用户提出任务需求或直接敲 /skill-name"] --> L1["第 1 层：扫描常驻 Skill 摘要<br/>(仅含 name + description + SKILL.md 路径)"]
    L1 --> M{"是否显式点名或 description 命中？"}
    M -- "未命中" --> N["跳过所有 Skill 正文，正常处理请求"]
    M -- "命中" --> L2["第 2 层：调用 read_file 读取 SKILL.md 全文"]
    L2 --> S{"步骤是否需要外部资料或脚本？"}
    S -- "需要查阅细节" --> R["第 3 层：按需读取 references/ 或 examples/"]
    S -- "需要执行检查" --> SC["第 3 层：运行 scripts/ 封装脚本"]
    S -- "纯步骤指引" --> V
    R --> V["按 SKILL.md 验收条款检查结果"]
    SC --> V
    V --> O["输出带证据的结论或修复建议"]
{% endmermaid %}

---

## 三、标准目录结构与 `SKILL.md` Frontmatter 规范

一个合规的 Skill 必须以独立目录的形式放在 `skills/` 下：

```text
skills/<skill_name>/
├── SKILL.md          # 必填：主指令与 YAML frontmatter
├── scripts/          # 可选：可执行辅助脚本（Shell / Python 等）
├── references/       # 可选：大块参考手册、错误码表、Checklist
├── examples/         # 可选：范例配置或参考实现
└── resources/        # 可选：模板文件、静态素材
```

`SKILL.md` 顶部必须带 YAML frontmatter，核心字段非常克制：

```markdown
---
name: release-preflight
description: >-
  Run pre-release checks before cutting a production tag or deploying a service.
  Use when the user asks to prepare a release, verify changelog/version bumps,
  or run pre-deploy verification. Do not use for routine local commits or draft PRs.
metadata:
  icon: verified
---

# Release Preflight Runbook

1. 执行环境与工作区校验脚本：[verify.sh](./scripts/verify.sh)
2. 遇到环境变量或数据库变更项时，再按需查阅 [checklist.md](./references/checklist.md)
```

三个容易写错的细节单独拎出来说：

1. **`name`（必填）**：全局唯一标识，统一用小写字母加短横线（kebab-case），建议和文件夹名保持一致，敲斜杠命令或排查冲突时一眼能对上。
2. **`description`（必填，最关键字段）**：模型决定要不要翻开这本手册，**全靠这一段话**。官方建议用**第三人称**，把三件事写透：**做什么 + 什么时候触发 + 什么时候不要用**。别写成“一个很好用的发布工具”，要写成具体的触发条件和边界。
3. **`metadata`（可选）与相对路径链接**：部分面向 UI 展示的 Skill 会附带 `metadata` 块，比如本机内置的 `mcp-app-development/SKILL.md` 就声明了 `metadata.icon: handyman`。在正文中引用自带脚本或参考文档时，直接用标准相对路径 Markdown 链接（如 `[prepare.sh](./scripts/prepare.sh)`），模型读到 `SKILL.md` 的绝对路径后就能准确推算出脚本位置。

---

## 四、发现路径、5 级优先级与本机目录实测

Antigravity 发现 Skills 的逻辑和 Rules 一脉相承，但多了一条针对内置 Skill 的“显式挂载”约束。冲突时（比如项目和全局都有一个叫 `code-review` 的 Skill），**高优先级直接覆盖低优先级**。

按官方 `agy-customizations` 文档，从高到低的 5 级优先级如下：

| 优先级 | 来源层级 | 发现路径 / 配置方式 | 说明 |
| :--- | :--- | :--- | :--- |
| **P1** | 工作区向上遍历 | `CWD → ... → .git` 沿途 `.agents/skills/*/SKILL.md` | 越靠近 CWD 越优先；兼容 `.agent/`、`_agents/`、`_agent/` |
| **P2** | 工作区声明式配置 | `.agents/skills.json` | 显式挂载非默认目录，支持 `entries` + `inherits` + 过滤 |
| **P3** | 全局目录发现 | `~/.gemini/config/skills/`（及兼容 `~/.agents/skills/`） | 本机所有工作区通用，同时加载已启用插件内的 `skills/` |
| **P4** | 内置 Skills | `~/.gemini/antigravity-cli/builtin/skills/` | 随客户端分发，**按 Agent 配置显式挂载，而非盲扫** |
| **P5** | 全局声明式配置 | `~/.gemini/config/skills.json` | 挂接本机自定义的共享目录，优先级最低 |

{% note info %}
**关于 P4 内置 Skills 的实测印证**：我在本机 `agy v1.5.19` 上 `ls ~/.gemini/antigravity-cli/builtin/skills/` 一共看到 **16 个**内置 Skill（`agy-customizations`、`antigravity_guide`、`automation`、`conversations`、`generative_ui`、`mcp-app-development`、`migrate-agent-settings`、`migrate-workflows`、`native_swarm`、`permissioned-github`、`plugin`、`run-workflow`、`swarm_monitor`、`swarm_narrator`、`swarm_pane`、`ui-plugin-navigation`）。但在普通终端会话里，系统提示词并不会把 16 个全塞进去，而是只挂载当前 Agent 配置需要的子集（例如 `agy-customizations`、`antigravity-guide`、`conversations`、`run-workflow` 等）。这就是文档里强调的“按名称挂载而非目录盲扫”。
{% endnote %}

下面是我这台 Linux 开发机上目前实际生效的 Skills 目录布局实测：

![本机内置与自定义 Skills 目录及 SKILL.md 结构实测](/img/antigravity/06-skills-layout-demo.webp)

可以看到四类真实来源各自归位、互不干扰：
- **本机内置（16 个）**：位于 `~/.gemini/antigravity-cli/builtin/skills/`，覆盖定制说明、工作流编排、MCP App 开发、多智能体 Swarm 协作等；
- **个人全局自定义**：位于 `~/.gemini/config/skills/browser-tab-group/`，只有 34 行 `SKILL.md`（2,642 字节），把查询会话标题并拼接浏览器扩展重定向 URL 的逻辑封装进了 `scripts/session-tab-url.py`——典型的“薄说明 + 重脚本”；
- **跨工具兼容目录**：位于 `~/.agents/skills/` 下的 `code-review`（29 行）、`debug-root-cause`（30 行）、`git-commit`（25 行），全部控制在 1.2~1.7 KB 以内，平时几乎零负担；
- **插件附带 Skills**：安装启用了本地 `abc` 插件后，`~/.gemini/config/plugins/abc/skills/` 下的 `accept`、`config`、`connect`、`copy` 四个技能自动并入可用列表，不需要手动拷贝。

---

## 五、手把手封装一个项目 Skill（含 monorepo 共享与 `/learn` 沉淀）

光看规范不够落地，下面直接写一个能直接抄进业务仓库的 **`db-migration-check`** Skill，专门用来在提交或上线数据库变更前做自动化核查。

### 1. 目录拆法

```text
.agents/skills/db-migration-check/
├── SKILL.md
├── scripts/
│   └── verify.sh
└── references/
    └── checklist.md
```

### 2. 主文件 `SKILL.md`（精简入口 + 显式验收）

```markdown
---
name: db-migration-check
description: >-
  Review and verify SQL database migration files before merging or deploying.
  Use when the user creates, edits, or audits files under migrations/, asks to
  check schema changes, or prepares a release involving DB changes. Do not use
  for read-only SQL queries or ORM model refactors with no migration diff.
---

# Database Migration Check

## Steps

1. Run the static checker against changed migration files:
   [verify.sh](./scripts/verify.sh)
   - If the script exits non-zero, stop and inspect every reported file and line.
2. Check rollback safety and lock impact:
   - For high-risk operations (`ALTER TABLE` on core tables, index builds, column drops),
     read [checklist.md](./references/checklist.md) before approving.
3. Verify locally:
   - Run the project's migration dry-run / up-and-down test against a local test DB,
     confirming zero errors and clean `git status`.

## Done Criteria

- Report exact command output from `verify.sh` and the local dry-run.
- Classify findings as Blocker / Warning with `file:line` references.
- Never claim safe if `verify.sh` or dry-run was skipped.
```

### 3. 封装脚本 `scripts/verify.sh`（不写死当前工作目录）

```bash
#!/usr/bin/env bash
set -euo pipefail

# 用仓库根目录定位，避免在不同子目录调用时路径失效
REPO_ROOT="$(git rev-parse --show-toplevel)"
MIG_DIR="${REPO_ROOT}/migrations"

if [ ! -d "$MIG_DIR" ]; then
  echo "ERROR: migrations/ directory not found at ${MIG_DIR}" >&2
  exit 2
fi

CHANGED="$(git -C "$REPO_ROOT" diff --name-only -- migrations/ || true)"
if [ -z "$CHANGED" ]; then
  echo "OK: no modified migration files in working tree."
  exit 0
fi

FAIL=0
while IFS= read -r relpath; do
  [ -f "${REPO_ROOT}/${relpath}" ] || continue
  if grep -Ein 'DROP[[:space:]]+(TABLE|COLUMN)|TRUNCATE[[:space:]]+TABLE' "${REPO_ROOT}/${relpath}"; then
    echo "BLOCKER: destructive DDL detected in ${relpath}" >&2
    FAIL=1
  fi
done <<< "$CHANGED"

exit "$FAIL"
```

### 4. 大块细则下沉 `references/checklist.md`

把锁表分级表、大表加字段双写步骤、各数据库版本的在线 DDL 兼容说明全部放进 `references/checklist.md`。普通加个新表或小改动时，模型跑完 `verify.sh` 就结束了，根本不用读这份几百行的参考表；只有碰到高风险 DDL，才按步骤 2 把它拉进上下文。

回头对照官方手册给的四条最佳实践，这个例子每一条都踩在点上：
- **渐进披露**：主文件不到 35 行，大文档藏在 `references/`；
- **脚本封装复杂命令**：用 `scripts/verify.sh` 固化检查逻辑，模型不用现场手搓一堆容易漏转义的正则管道；
- **显式验收步骤**：写死退出码判断、本地 dry-run 和“未执行不得声称安全”的汇报口径；
- **不写废话常识**：不教模型什么是 SQL、怎么用 `git diff`，只写你们团队自己的检查门禁。

### 5. 用 `.agents/skills.json` 做团队 Monorepo 共享

在大型 monorepo 里，各业务线往往把通用技能集中在顶层的 `tools/agents/skills/`，而不是每个子服务各抄一份。这时在仓库 `.agents/skills.json` 里声明即可：

```json
{
  "inherits": [
    {
      "path": "../platform-standards/skills.json",
      "include_only": ["db-migration-check", "release-preflight"],
      "exclude": ["legacy-deploy"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/skills",
      "exclude": ["experimental-.*"]
    }
  ]
}
```

几个实测要注意的路径规则（来自 `docs/json_configs.md`）：
- `entries` 里的目录默认**只扫描一层**（`<entry>/<skill_name>/SKILL.md`），不会无限递归；
- `path` 支持绝对路径（`/` 开头）、家目录路径（`~/` 开头）和相对路径（先相对声明它的 dot-dir 所在目录解析，找不到再回退到仓库根）；
- 子目录启动会话时，从 CWD 到仓库根沿途每一个 `.agents/skills.json` 都会生效，团队成员 `git pull` 完直接可用。

### 6. 不想从零手写？用 `/learn` 反向沉淀

写 Skill 最高效的姿势，往往不是凭空闭门造车，而是**先把一次复杂任务跑通，再用 `/learn` 反向抽成 Skill**。

比如你今天花半小时带 Agent 调通了“构建 Docker 镜像 → 推送测试仓库 → 查 K8s Pod 日志 → 验证健康接口”的整套链路，中间踩了两个环境变量坑、改了一次启动参数。问题解决后，别急着关会话，直接敲 `/learn` 让它把刚才验证通过的有效步骤和踩坑边界整理成 `.agents/skills/<name>/SKILL.md`（需要时顺手把命令抽进 `scripts/`）。你只需要把生成的 `description` 和验收标准微调一下，下次团队里谁再遇到同样的发布排查，一句话就能复用整套流程。

---

## 六、写 Skill 最容易踩的 5 个坑

1. **`description` 写得太宽或太糊**
   写成“帮助开发者写好代码并修复 bug”，结果每轮普通对话都误触发，白读正文；反过来写得太学术、不含用户真实会说的高频词（如 PR、diff、migration、发版），模型又死活匹配不上。**修法**：用第三人称明确列出 2~3 个具体触发句式，再补一句 `Do not use for ...` 划清负边界。
2. **把所有文档全塞进一份大 `SKILL.md`**
   写着写着把错误码字典、历史案例、API 字段表全贴进主文件，动辄 600 行，彻底毁掉渐进披露。**修法**：`SKILL.md` 只当“目录 + 步骤骨架”（建议压在 100 行以内），超过半屏的参考资料一律拆进 `references/` 按需链接。
3. **脚本里写死相对当前工作目录的路径**
   在仓库根目录测得好好的 `./migrations` 或 `./scripts/helper.py`，一旦用户在 `services/order/` 子目录下启动 `agy`，脚本直接报 `No such file or directory`。**修法**：脚本内部用 `SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"` 定位自带资源，用 `git rev-parse --show-toplevel` 定位仓库根。
4. **只写“怎么干”，不写“怎么验”和“失败怎么办”**
   只有 1-2-3 执行步骤、没有验证信号时，模型遇到半截报错很容易自己脑补“看起来没问题”直接收工。**修法**：每个关键步骤后必须附带可机读的校验动作（非零退出码即停、检查指定日志关键字、运行 dry-run）和明确的回滚/中断条件。
5. **需要连带 MCP、Hooks 一起跨仓库分发时，还靠零散拷 Skill 目录**
   当一个流程既要靠 Skill 教步骤、又要配专属 MCP Server 调外部接口、还得挂一个 `PreToolUse` Hook 防误操作时，单靠 `.agents/skills/` 很难让全组一键对齐。遇到这种组合需求，就该把它升格成一个完整的 **Plugin** 打包分发——这部分我们留到本系列第 9 篇专门拆解。

{% note warning %}
**权限边界提醒**：和 Rules 一样，Skill 也是 Prompt 层指引，不是权限防火墙。脚本里如果有删除资源、推送生产分支、改生产库等高危动作，不要只在 `SKILL.md` 里写“请先询问用户”，下一篇的 `hooks.json` 才能在工具执行前做强制拦截。
{% endnote %}

---

## 系列导航

- 目录：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[Rules：`AGENTS.md` / `GEMINI.md` 分层发现与上下文预算](/2026/11/28/antigravity/05-rules-agents-md-and-budget/)
- 下一篇：[Hooks：用 `hooks.json` 做生命周期拦截与参数改写](/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/)
