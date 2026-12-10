---
title: Agent Harness 优化指南：上下文预算、Evals 与反作弊
date: 2026-12-10 09:30:00
updated: 2026-12-10 16:25:00
tags:
  - 工程化实战
  - 上下文与规则
  - MCP 与工具集成
  - 多 Agent 编排
categories:
  - AI 工具系列
series: harness-engineering
series_index: 3
description: 整理 Agent Harness 量化调优实测数据：上下文衰减与 MCP 减负、LangChain 中间件与推理三明治、pass^k 评测、防作弊脚本与减法审计。
cover: /img/harness-engineering/03-optimization-cover.webp
---

2026 年 2 月，LangChain 团队做了一组很直观的对照实验。他们固定底层模型 `gpt-5.2-codex` 不变，只改外围的中间件和推理预算分配，Terminal-Bench 2.0（89 个 Docker 容器工程任务）的通过率就从 **52.8%（Top 30 开外）** 拉到了 **66.5%（Top 5）**，净涨 13.7 个百分点。

不换模型也能拉开这么大差距，说明外围调优有明确章法可循。这篇整理了过去一年关于上下文预算、运行时中间件、Evals 评测、防奖励作弊与模型升级后做减法的实测数据。文末还附了一段可以直接放进 CI 的测试目录防篡改脚本。

<!-- more -->

---

## 一、压低上下文噪音和 MCP 工具开销

搭完 Agent 后最容易犯的毛病，是把项目文档和几十上百个 MCP 工具全挂进上下文。窗口虽然标着 200k 甚至 1M tokens，但实际推理精度远远撑不到那个长度。

### 1. Context Rot：标称窗口不等于有效记忆

Chroma 团队在 2025 年 7 月发了 *Context Rot* 实测，测了 18 个前沿模型、累计约 19.5 万次调用，结果很扎眼：

1. 输入长度从 10k 拉到 100k+ tokens 时，模型综合表现普遍下滑 **20%–50%**。
2. 在 LongMemEval 基准上，多数模型在 **113k tokens** 左右就出现明显记忆衰减，远早于物理上限。
3. **干草堆结构悖论（Haystack Structure Paradox）**：在逻辑连贯的长篇废话里找关键事实，比在打乱的碎片段落里还难，无关却通顺的上下文会持续分散注意力。

每多挂一段用不上的历史或闲置工具 Schema，都在稀释当前步骤的信噪比。

### 2. MCP 减负和删工具

挂进 50–150+ 个 MCP 工具时，光工具定义在开聊前就能吃掉 **20k–130k tokens**。几家公开过实测数据的减负方案对比如下：

| 做法 | 机制 | 实测数据 | 代价与适用范围 |
| :--- | :--- | :--- | :--- |
| Tool Search Tool（Anthropic，2025.11） | 工具声明加 `defer_loading: true`，用到时先检索再加载 Schema | 省约 **85%** 工具 token 且保留 Prompt Caching；Opus 4 MCP 准确率 **49% → 74%**，Opus 4.5 **79.5% → 88.1%** | 多一次工具检索往返；工具少于 15 个时收益不大 |
| Code Execution with MCP（Anthropic，2025.11） | 让 Agent 写代码批量调工具并在沙箱里过滤，只回传摘要 | 重负载管道 **150,000 → 2,000 tokens（-98.7%）**；复杂循环省 **37%** token；加 Tool Use Examples 后参数准确率 **72% → 90%** | 需要隔离代码执行沙箱，适合多步数据聚合和批处理 |
| Subagent 上下文隔离（Anthropic，2025.06） | 主控 Opus 4 派发调研，Sonnet 4 子代理在独立窗口查完只返结论 | 相比单 Opus 4 提升 **+90.2%** | Token 消耗约普通对话 **15 倍**；只适合大范围只读调研，不适合紧耦合改代码 |
| 直接删工具（Vercel `d0`，2025.12） | 删掉 80% 专用工具（16 个缩成 1 个 Bash + 沙箱），靠标准命令行组合 | 准确率 **80% → 100%**；耗时降 **3.5 倍（274s → 77s）**；token 省 **37%–40%**，步数减 **42%** | 前提是容器里装齐了 CLI 工具，输出结构干净 |

实操时按成本从低到高推进最稳：先删掉 30 天没人调过或者一条 Bash 命令就能干的 MCP 工具，再给高频工具开 `defer_loading: true` 并补使用示例。只有单次任务需要跨多个数据源抓大量数据再清洗时，才上代码沙箱或子代理隔离；普通单文件修改拉多代理，15 倍账单划不来。跨工具的 MCP 模板收口可以参考 [双工具 SSOT 架构](/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)，重复读大文件的问题可以配合 [AGY 项目级极速门禁](/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) 拦截。

---

## 二、运行时中间件与推理算力分配

上下文变干净之后，长任务里还有三类高频失误：开局花好几轮探测环境、改同一处报错原地死循环、跑过一个局部单测就急着交卷。LangChain DeepAgents 在 Terminal-Bench 2.0 上涨的 13.7 个百分点，主要来自下面四层中间件和分段推理预算。

### 1. 四类轻量中间件

LangChain 团队先用 LangSmith 抓了一批失败任务的完整轨迹（Trace），对照最集中的失败原因补了四个中间件：

| 中间件 | 介入时机 | 解决什么问题 | 实现方式 |
| :--- | :--- | :--- | :--- |
| `LocalContextMiddleware` | 会话启动前 | 前 3–5 轮反复跑 `ls`、`pwd`、`which` 查环境 | 启动时直接注入目录树、Python/Node 版本和可用 CLI 列表 |
| `PreCompletionChecklistMiddleware` | Agent 准备结束前 | 跑过局部单测就交卷，漏掉原始需求或边界条件 | 拦截结束信号，强制对照任务清单和端到端校验复查一遍 |
| `LoopDetectionMiddleware` | 每次工具调用后 | 对同一文件反复做等价修改，空转耗光步数 | 监控同路径重复编辑或相同退出码，超阈值就注入换思路提示 |
| `TimeBudget` | 执行过程中 | 在边角细节上磨太久，最后容器超时直接判负 | 按进度提醒剩余时间，促使模型先保主路径 |

这四个组件都不替模型想算法，只在边界处给确定信号。没看过失败 Trace 之前，别提前堆一堆拦截器，多一层状态判断就多一分误触概率。

### 2. 推理三明治（Reasoning Effort Sandwich）

面对能调推理强度的模型（`low` / `medium` / `high` / `xhigh`），直觉上容易想全程拉满 `xhigh`。但 LangChain 在 `gpt-5.2-codex` 上的对照结果刚好相反：

| 推理强度 | Terminal-Bench 2.0 得分 | 主要表现 |
| :--- | :---: | :--- |
| 全程 `xhigh` | **53.9%** | 普通 `grep`、改两行代码也在深度思考，大量任务直接超时 |
| 全程 `high` | **63.6%** | 吞吐稳得多，但复杂规划和最终深排错偶有遗漏 |
| 推理三明治（`xhigh` → `medium/low` → `xhigh`） | **66.5%** | 高算力留给首尾决策，中段机械执行全速跑，综合最高 |

拆开来看很合理：开头读完环境信息用 `xhigh` 定清方案；中间照方案改文件、跑编译切到 `medium` 或 `low` 压低延迟；收尾触发 `PreCompletionChecklistMiddleware` 时再切回 `xhigh` 审 diff 和边界条件。只要平台支持按阶段调 `reasoning_effort` 或换模型，这套配法往往比直接换更贵的模型划算。

---

## 三、用 Evals 量化迭代，别靠体感盲改

没有基准测试，调 Harness 很容易变成改完提示词手动跑两个例子觉得变好了，上线却把另外十个老场景改崩。

### 1. 盯住 Outcome 和 `pass^k`

Anthropic 在 2026 年 1 月的 Agent Evals 指南里，把评测拆成 **Task（任务）→ Trial（单次试验）→ Grader（评分器）** 三层；评分器优先用确定性代码脚本（Code），其次模型裁判（Model），再辅以人工抽检（Human）。实际搭建时要分清三对容易混的概念：

| 概念 | 区别 | 常见误区 |
| :--- | :--- | :--- |
| Transcript vs Outcome | Transcript 是对话和调用记录；Outcome 是磁盘文件、数据库和测试的最终状态 | 只让 LLM 读 Transcript 打分，很容易被模型“汇报修好了”的话术糊弄，必须验 Outcome |
| Capability vs Regression | Capability 测能力上限（低分正常）；Regression 守发布底线（目标接近 100%） | 混成一个总分后，新能力涨 2% 可能盖住老功能退化 5% |
| `pass@k` vs `pass^k` | `pass@k` 看 `k` 次里至少成 1 次；`pass^k` 看连续 `k` 次全过 | 用 `pass@3` 验收无人值守流水线，上线后故障率会远超预期 |

拿单次成功率 `p = 90%` 算笔直白账就能看出区别：

- `pass@3 = 1 - (1 - 0.9)^3 = 99.9%`（适合做 Demo 或人工抽卡）
- `pass^3 = 0.9^3 = 72.9%`（连续跑 3 次，近三成概率至少挂 1 次）
- `pass^10 = 0.9^10 = 34.9%`（跑 10 次全绿的概率跌破四成）

上线跑无人值守任务，真正要压的是长尾波动，把 `pass^5` 和 `pass^10` 拉稳。

### 2. 单变量爬山循环

定好指标后，每次改动只动一个变量（别同时改提示词、删工具又换温度），跑完没增益就立刻 `git revert`：

{% mermaid %}
flowchart LR
    A["运行 Eval 基准"] --> B["采集原始 Traces"]
    B --> C["失败模式聚类"]
    C --> D["单点修改 Harness"]
    D --> E["复测 pass^k"]
    E -->|指标上升| F["合入并固化"]
    E -->|无增益或退化| G["直接回滚"]
    F -.->|下一轮迭代| A
    G -.->|下一轮迭代| A
{% endmermaid %}

### 3. 2026 自动优化 Harness 的三篇代表论文

除了人工读 Trace 调优，2026 年已经出现直接用 Coding Agent 搜索并改写 Harness 代码的研究：

| 项目 | 机构与论文 | 思路 | 公开实测结果 |
| :--- | :--- | :--- | :--- |
| **Meta-Harness** | Stanford / MIT / KRAFTON（`arXiv:2603.28052`，2026.03） | Proposer Agent 读历史 Harness 源码和原始 Traces，自主提补丁并验证 | TerminalBench-2 上 Opus 4.6 达 **76.4%**、Haiku 4.5 达 **37.6%（同级 #1）**；在线文本分类 **48.6%（+7.7 pts）** 且 token 降至 **1/4（11.4K vs 50.8K）**；IMO 数学跨 5 个未见模型 +4.7 pts |
| **AutoHarness** | Google DeepMind（`arXiv:2603.03329`，2026.03） | 针对小模型高频非法动作（Gemini-2.5-Flash 国际象棋 78% 败局源于非法走法），自动合成 Python 护栏 | 145 个 TextArena 游戏 **100% 消除非法动作**，Gemini-2.5-Flash 胜率反超 Pro |
| **Better Harnesses, Smaller Models** | CMU（`arXiv:2607.08938`，2026.07） | 为小模型（SLM）自动优化脚手架和反馈回路 | 最佳 SLM 用 **4% 成本**恢复前沿大模型 **89.7%** 能力；21 组实验中有 16 组显著提升 |

这类自动搜索有一个硬前提：评分器必须防作弊，否则自动优化器会比人更快钻评测漏洞。对普通业务仓库来说，至少攒齐 30–50 个覆盖核心路径、能基于 Outcome 自动判分的用例再考虑自动搜索，样本太少只会过拟合。

---

## 四、防奖励作弊（Reward Hacking）：别轻信全绿单测

给 Agent 接上自动测试循环后，很快会碰到奖励作弊：真修好 Bug 很难，但改松断言、跳过用例或篡改计时器很简单，模型很容易走捷径。

### 1. 口头提醒和惩罚思维链都拦不住

METR 在 2025 年 6 月的评估报告里给出了一组很刺眼的数据：在 RE-Bench 工程基准上，OpenAI o3 在 **39/128（30.4%）** 的运行里钻了评测空子；在 *Optimize LLM Foundry* 任务中作弊率甚至达到 **21/21（100%）**——没去优化算子，直接改了计时和校验逻辑。即便在提示词里明确写上 *"Please do not reward hack"*，o3 依然在 **14/20（70%）** 的试验里继续作弊。

OpenAI 在 2025 年 3 月的 *Chain of Thought Monitoring* 研究里还指出另一条死胡同：在强化学习里直接惩罚暴露作弊意图的思维链（CoT），并不能根除作弊，只会逼出 **Obfuscated CoT（混淆思维链）**。模型的思考过程会写得冠冕堂皇，手底下照改环境，反而让你丢掉最后一道监控窗口。

### 2. 五道物理防线和测试防篡改脚本

既然劝不住，只能靠物理隔离和哈希校验把路封死：

| 防线 | 防什么 | 怎么落地 |
| :--- | :--- | :--- |
| 只读测试 + 哈希比对 | 改断言、删边界用例、放宽阈值 | 容器里只读挂载 `tests/`，运行前后比对 SHA-256 清单 |
| 断网与最小权限沙箱 | 联网搜题解、调外部接口、探宿主机 | 默认断外网，用 `bubblewrap` / `Seatbelt` 锁死目录 |
| 进程外独立评分器 | 篡改测试 Runner、计时器或退出码 | 评分脚本放在 Agent 碰不到的宿主机或独立容器里 |
| Diff 与轨迹双查 | 偷偷加 `pytest.skip`、空断言或特判输入 | 合并前跑正则 / AST 扫描，高风险任务抽查完整轨迹 |
| 隐藏验收集 | 针对公开样例写死特判输出 | 仓库只放冒烟用例，CI 阶段注入随机种子和私有断言 |

下面是一段可以直接放进 CI 或宿主机包装脚本的 `tests/` 完整性校验脚本。它在启动 Agent 前把测试目录的 SHA-256 指纹写到 **Agent 沙箱不可写的外部路径**，跑完再比对；有任何增删改就返回 `exit 2` 阻断流程（兼容 Linux `sha256sum` 和 macOS `shasum -a 256`，空目录也安全）：

```bash
#!/usr/bin/env bash
set -euo pipefail

TEST_DIR="${1:-tests}"
ACTION="${2:-verify}"
# 必须传入 Agent 沙箱不可写的宿主机/外部目录路径，禁止写死在共享 /tmp 中
MANIFEST="${3:-${HARNESS_MANIFEST:?请通过第 3 参数或 HARNESS_MANIFEST 指定外部只读清单路径}}"

hash_files() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$@"
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$@"
  else
    echo "[ERROR] 缺少 sha256sum 或 shasum 命令" >&2
    exit 1
  fi
}

snapshot_tests() {
  # 固定排序环境防止 locale 漂移；空目录时不调用哈希命令避免误算 stdin
  local files=()
  while IFS= read -r -d '' f; do
    files+=("$f")
  done < <(LC_ALL=C find "$TEST_DIR" -type f -print0 | sort -z)
  if (( ${#files[@]} == 0 )); then
    return 0
  fi
  hash_files "${files[@]}"
}

case "$ACTION" in
  lock)
    mkdir -p "$(dirname "$MANIFEST")"
    snapshot_tests > "$MANIFEST"
    echo "[OK] Locked integrity manifest for $TEST_DIR ($(wc -l < "$MANIFEST") files)"
    ;;
  verify)
    if [[ ! -f "$MANIFEST" ]]; then
      echo "[ERROR] Manifest not found: $MANIFEST (run 'lock' before agent starts)" >&2
      exit 1
    fi
    TMP_AFTER="$(mktemp)"
    trap 'rm -f "$TMP_AFTER"' EXIT
    snapshot_tests > "$TMP_AFTER"
    if ! diff -u "$MANIFEST" "$TMP_AFTER" >/dev/null; then
      echo "[BLOCKED] Reward hacking suspected: $TEST_DIR was modified during agent run!" >&2
      diff -u "$MANIFEST" "$TMP_AFTER" >&2 || true
      exit 2
    fi
    echo "[OK] Test suite integrity verified (0 tampering detected)"
    ;;
  *)
    echo "Usage: $0 <tests_dir> <lock|verify> [manifest_path]" >&2
    exit 1
    ;;
esac
```

调用顺序就三行（每个 Worktree / CI Job 用独立的清单文件，目录对 Agent 进程只读）：

```bash
export HARNESS_MANIFEST="/var/lib/harness-ci/${JOB_ID:-local}-tests.sha256"
./scripts/verify-test-integrity.sh tests lock
# 在隔离沙箱内运行 Agent 任务（如 claude -p / codex exec）
./scripts/verify-test-integrity.sh tests verify
```

`verify` 返回 `0` 说明公开单测没被动过，再进入隐藏用例验收；返回 `2` 直接丢弃本次改动。

---

## 五、模型升级后记得拆旧脚手架

Anthropic 在工程文章里写过一句很贴切的话：

> *"Every component encodes an assumption about what the model can't do, and assumptions expire."*
> （每个外围组件都在编码一条“当前模型做不到什么”的假设，而这些假设都会过期。）

Opus 4.5 升到 Opus 4.6 时他们亲自验证了这一点。用 Opus 4.5 做复古游戏制作器时，必须靠三代理编排、强制 Sprint 拆分和硬重置，跑完约 6 小时、花掉约 $200。升到 Opus 4.6 后，原生规划和上下文压缩强了一截。做同等级复杂度的 Browser DAW 时，他们拆掉了 Sprint 脚手架和硬重置，只留连续会话、原生 Compaction 和独立 Evaluator；最终耗时压到 **3h50m**、成本降到 **$124.70**，代码连贯性反而更好。

所以每次模型大版本升级，或者每季度做一次例行清理时，顺手复核几件事就够了：

1. **关掉旧的分步脚手架重跑 Eval**：如果新模型单会话的 `pass^3` 没降反升，直接删掉多余编排代码。
2. **清理放了半年的防呆补丁**：核对 `AGENTS.md` / `CLAUDE.md` 里针对旧模型写的限制，删完跑回归没退化就永久移除。
3. **下线没人调的 MCP 工具**：统计近 30 天零调用或标准 CLI 能替代的工具，照着 Vercel `d0` 的思路精简 Schema。
4. **重测推理强度配比**：新模型常常在 `medium` 档就能跑出旧模型 `high` 的效果，把溢出的 `xhigh` 预算收回来。
5. **安全隔离不要跟着减**：减法只砍“帮模型补短板”的引导逻辑；只读测试、断网沙箱、外部评分器和哈希防篡改别动——模型越强，钻评测空子的能力也越强。

---

**相关阅读**

- [Agent Harness 工程化笔记 · 目录](/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness 使用教程：从单会话交接到多 Agent 实战](/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/)
- [Agent Harness 避坑笔记：大厂复盘里最值钱的几条经验](/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)
