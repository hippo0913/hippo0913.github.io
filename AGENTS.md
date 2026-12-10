# AGENTS.md

项目级约定（`hippo0913.github.io` 博客仓库）：

## 写作与质量规范（v3.0）

完整说明见 `.agents/skills/blog-publish/SKILL.md`，核心要求如下：

- **实话实说，绝不编造**：所有命令、参数、配置键、报错与数据必须来自本机实测、仓库代码或官方文档，禁止凭记忆瞎写；写实操文带真实环境与输出，纯资料整理就老实按笔记写，不装一线复盘。
- **说人话，去 AI 腔**：开头直入问题；避开营销膨胀词、生造黑话（如“止血配方”“爆炸半径”“概率服从度”）、高频“不是 A 而是 B”排比和机械串场词；表格讲清的内容不在正文按 `1.1~1.6` 重复扩写；长短句自然混用；能用表格或目录树说清就不画 Mermaid。
- **发布前两道检查**：
  1. 脚本检查：`npm run lint:content`（`ERROR` 清零，`WARN` 核对清理）+ `verify_translation.py --all-langs` + 4 平台 `--validate-all`；
  2. 翻译前独立审稿：中文原稿定稿前，按事实准确性、人话手感、视角边界和图表必要性复核一遍，改顺再翻 6 语种。

## 发布与预览偏好

- **不接受本地预览**：文章、样式或主题配置修改完成后，仅在本地执行 `npm run build`（或 `./node_modules/.bin/hexo generate`）验证构建无误（如需自检可快速核对编译产物后立即清理，不要留本地预览服务或让用户看 `127.0.0.1` / `localhost`）。
- **直接推送线上并给链接**：用户明确允许发布时，精准暂存本次文件后 `git commit` + `git push` 到 `origin/master`，待 GitHub Actions（`.github/workflows/pages.yml`）部署完成后，直接给用户可点击的线上链接（`https://hippo0913.com/...`）。
- 提交时不要暂存无关未跟踪文件（如 `.marscode/`、`tmp/`）。
