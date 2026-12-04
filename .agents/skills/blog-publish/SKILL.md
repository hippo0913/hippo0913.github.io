---
name: blog-publish
description: 小河马博客（hippo0913.github.io，Hexo + Butterfly）的写作、配图、构建校验与发布上线标准流程。凡是在本仓库新建文章、修改博文、生成封面/配图或执行发布上线时激活本技能。
---

# 小河马博客发布流程（blog-publish）

本技能固化 `hippo0913.github.io`（Hexo 7 + Butterfly 5）从选题到线上发布的标准 SOP。

## 1. 先检查现状与并行边界

开始写或改之前，先做两项快速检查：
1. 查看 `git status --short`：若存在其他会话未提交的改动，**严格隔离，绝不触碰或覆盖无关文件**。
2. 核对 `source/_posts/` 现有目录结构、分类（`categories`）、标签（`tags`）与系列名（`series`），优先复用已有标签，不随意造新标签；如涉及已有连载系列，确认不与其他会话负责的系列冲突。

## 2. Front Matter 规范

每篇文章开头必须包含完整 Front Matter：

```yaml
---
title: 文章标题
date: YYYY-MM-DD HH:mm:ss
updated: YYYY-MM-DD HH:mm:ss
tags:
  - 标签1
  - 标签2
categories:
  - 分类名
# 若属系列文章则补充：
# series: 系列标识
# series_index: 1
description: 100 字以内的核心摘要，用于首页卡片与 SEO
cover: /img/<主题目录>/<slug>-cover.webp
---
```

- 文件路径：`source/_posts/<主题目录>/<slug>.md`（permalink 为 `:year/:month/:day/:title/`，注意避免 slug 冲突）。
- 已有系列文章文末保留或更新系列导航，同步更新对应 `*-series-index.md`。

## 3. 写作与脱敏规范

- **语言与语气**：中文，轻松直接、像朋友实战复盘，避免空泛说教。
- **结构**：痛点/引言 → `<!-- more -->` → 分小节正文 → 总结/下一步。
- **术语可读性**：首次出现专业术语时用括号或一句话说明白。
- **代码块**：必须标注语言（如 `bash`、`yaml`、`python`、`json`）。
- **严格脱敏**：文中涉及本机命令、日志或配置文件时，替换真实用户名、主机名、邮箱、内网域名、Token 或私钥路径。

## 4. 封面与配图规范

- 优先使用本地静态图，存放在 `source/img/<主题目录>/`，统一使用 **`.webp`** 格式（体积小、与全站一致）。
- 需要新建封面图或配图时，调用 `image-generator` 生成后转换/压缩为 `.webp` 再放入 `source/img/<主题目录>/`；不在正文中引用临时 artifact 路径或本机绝对路径。
- **多语种配图规范（防外语站中文穿帮）**：
  - **架构图 / 流程图 / 时序图优先使用 `{% mermaid %}`**：纯文本图表会随 7 语种翻译自动本地化，零额外作图与维护成本；仅当 Mermaid 无法表达的高密度信息图时才输出位图。
  - **通用软件实机截图优先英文 UI**：终端、IDE、编辑器、浏览器等通用工具截图尽量直接使用英文界面与英文示例内容，一图通吃 7 语种（展示中文输入法或中文字体渲染的文章除外）。
  - **含大量中文说明的位图按中/英双轨维护**：中文主站与繁中站使用 `source/img/<相对路径>`，如需为 `en/ja/ko/es/fr` 提供英文版，在 `source/img/en/<相对路径>` 放置同名 `.webp` 即可——构建脚本（`scripts/i18n-bridge.js`）会在构建期自动分流并注入真实宽高，**不要修改任何外语 Markdown 里的图片路径**。
- 校验每张图片的站内路径（`/img/...`）在 `source/img/` 下真实存在，且 `source/img/en/` 中无孤儿文件。

## 5. 本地构建校验（不提供本地预览）

- **不接受本地预览**：不要启动或保留 `hexo server`，也不要让用户打开 `localhost` / `127.0.0.1`。
- 仅在仓库根目录运行构建校验，确认 0 报错且目标页面与图片已生成到 `public/`：

```bash
./node_modules/.bin/hexo generate
```

## 6. 精准提交与线上发布

1. **只暂存本次改动的文件**，严禁 `git add .` 或 `git add -A`，严禁暂存无关未跟踪文件（如 `IMPLEMENT_MEMORY_SYSTEM.md` 或其他会话的改动）：

```bash
git add source/_posts/<本次文件> source/img/<本次图片>
git commit -m "post: <文章标题或修改摘要>"
git push origin master
```

2. 推送后会由 `.github/workflows/pages.yml` 自动构建上线（约 1 分钟）。
3. 完成后直接给出可点击的线上链接：
   `https://hippo0913.com/YYYY/MM/DD/<slug>/`
