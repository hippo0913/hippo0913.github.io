# AGENTS.md

项目级约定（`hippo0913.github.io` 博客仓库）：

## 发布与预览偏好

- **不接受本地预览**：文章、样式或主题配置修改完成后，仅在本地执行 `./node_modules/.bin/hexo generate` 验证构建无误（如需自检可快速核对编译产物后立即清理，不要留本地预览服务或让用户看 `127.0.0.1` / `localhost`）。
- **直接推送线上并给链接**：确认改动无误后直接 `git commit` + `git push` 到 `origin/master`，待 GitHub Actions（`.github/workflows/pages.yml`）部署完成后，直接给用户可点击的线上链接（`https://hippo0913.github.io/...`）。
- 提交时不要暂存无关未跟踪文件（如 `IMPLEMENT_MEMORY_SYSTEM.md`）。
