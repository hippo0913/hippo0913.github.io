---
name: blog-translate
description: 小河马博客（hippo0913.com）中英双语静态站（/ <-> /en/）的增量自动翻译、独立审校、机械门禁校验与站内双语链接升级标准流程。凡是将 source/_posts/ 博文同步翻译到 source-en/_posts/ 时激活本技能。
---

# 小河马博客双语自动翻译与审校流程（blog-translate）

本技能确保每篇中文源文（`source/_posts/<rel>.md`）以**「翻译执笔 → 独立审校 → 机械门禁 → 站内互链升级 → 双语编译验证」**五步高质量同步到英文站 `source-en/_posts/<rel>.md`。

## 1. 盘点待翻译或有更新的文章

```bash
python3 .agents/skills/blog-translate/scripts/translation_status.py
```

脚本按系列优先级列出 `missing`（未翻译）与 `outdated`（中文原文 sha256 已变化）的文章。

## 2. 第一关：翻译执笔
- 先阅读术语表与文风规范：[en-glossary.md](.agents/skills/blog-translate/en-glossary.md)。
- 严格保留 Front Matter 中的 `date`、`updated`、`series`、`series_index`、`sticky`、`cover` 完全一致，仅翻译 `title`、`description`、`categories`、`tags`。
- 完整保留所有代码块、`<!-- more -->`、`{% note %}`、`{% mermaid %}`（仅译 Mermaid 中文节点文字）与 `/img/...` 路径。
- 站内链接严格语言隔离：英文文章所有站内文章链接统一写 `/en/YYYY/MM/DD/.../`，**严禁**指向中文 URL 或附加 `(ZH)` / `(Chinese)` 标注（未译目标由 `scripts/i18n-bridge.js` 在构建期自动降级为纯文本，译完即自动激活可点击链接）。
- 写入 `source-en/_posts/<同路径>/<同文件名>.md`。

## 3. 第二关：独立审校（必须另起独立上下文）
- 由独立审校角色对照中文源文与英文初稿，结合 `en-glossary.md` 重点核查并直接修订：
  1. 技术语义、约束条件、数字、命令行参数零误译、零遗漏；
  2. 消除中式英语与生硬直译，保持母语级技术博客文风；
  3. 术语严格对齐 `en-glossary.md`；
  4. 代码块、命令、JSON/YAML 与文件路径零误改。

## 4. 第三关：机械硬门禁与站内链接自动升级

```bash
python3 .agents/skills/blog-translate/scripts/verify_translation.py source/_posts/<rel>.md
python3 .agents/skills/blog-translate/scripts/verify_translation.py --upgrade-links
```

校验不通过（返回非 0）时严禁提交或发布；必须修复后复检通过。

## 5. 更新账本、双语构建并推送上线

```bash
python3 .agents/skills/blog-translate/scripts/translation_status.py --mark-synced source/_posts/<rel>.md
npm run build
```

确认中文站与英文站均零报错、零 `/en/img/` 泄露后，显式 `git add` 变更文件并 `git commit && git push origin master`。
