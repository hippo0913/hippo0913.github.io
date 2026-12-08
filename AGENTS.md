# AGENTS.md

项目级约定（`hippo0913.github.io` 博客仓库）：

## 内容质量铁律（v2.0）

完整写作与审稿 SOP 见 `.agents/skills/blog-publish/SKILL.md`（融合 Diátaxis 四象限、Google E-E-A-T/GEO、阮一峰中文技术文档规范、Wikipedia 反 AI 味指纹与图表去 AI 味准则）：

- **先定文体，绝不编造**：每篇新文先归入 Diátaxis 四类之一（`Tutorial` / `How-to` / `Reference` / `Explanation`）；所有命令、参数、配置键、报错与性能数据必须有实测或官方文档依据，禁止凭记忆编造。
- **去 AI 味与图表克制**：首屏前 3 行直入痛点或结论；禁用空泛营销膨胀词、套路转折与整篇“加粗词+冒号”刷屏列表；**能用表格/目录树说清的绝不强画 Mermaid 流程图**，必须画图时按语义选 `sequenceDiagram` / `stateDiagram-v2` / `flowchart`，单节点精简为真实工程实体（`≤ 16` 字）。
- **两道发布前硬门禁**：
  1. 机械门禁：`npm run lint:content`（`ERROR` 必须清零，`WARN` 需核对清理）+ `verify_translation.py --all-langs` + 4 平台 `--validate-all`；
  2. 独立审稿关：新中文原稿定稿翻译前，须经独立审稿视角完成事实核查、去水去 AI 味与边界/踩坑复核。

## 发布与预览偏好

- **不接受本地预览**：文章、样式或主题配置修改完成后，仅在本地执行 `npm run build`（或 `./node_modules/.bin/hexo generate`）验证构建无误（如需自检可快速核对编译产物后立即清理，不要留本地预览服务或让用户看 `127.0.0.1` / `localhost`）。
- **直接推送线上并给链接**：用户明确允许发布时，精准暂存本次文件后 `git commit` + `git push` 到 `origin/master`，待 GitHub Actions（`.github/workflows/pages.yml`）部署完成后，直接给用户可点击的线上链接（`https://hippo0913.com/...`）。
- 提交时不要暂存无关未跟踪文件（如 `.marscode/`、`tmp/`）。
