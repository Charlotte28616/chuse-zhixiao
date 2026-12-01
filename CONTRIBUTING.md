# 团队协作与分支规范（初色智校）

> 适用：所有参与本项目迭代的成员。目标：多人并行开发不互相覆盖、历史清晰、随时可回滚。

## 一、分支模型
- `main`：主干，始终可运行。**受保护，禁止直接 push**，只能通过 Pull Request 合并。
- 功能分支：短生命周期，完成评审合并后即删除。

## 二、分支命名规范
格式：`<type>/<简短英文描述>`（小写、连字符 kebab-case，不要用中文和空格）

| type | 用途 | 示例 |
|---|---|---|
| `feature/` | 新功能 | `feature/ai-report-export` |
| `fix/` | 修复缺陷 | `fix/attendance-future-date` |
| `docs/` | 文档 | `docs/contributing` |
| `refactor/` | 重构（不改功能） | `refactor/business-split` |
| `style/` | 样式 / UI（不改逻辑） | `style/glass-sidebar` |
| `chore/` | 构建 / 杂项 | `chore/update-gitignore` |
| `hotfix/` | 线上紧急修复 | `hotfix/login-500` |

> 可选：加作者名便于区分，如 `feature/zhang-attendance-single`。

## 三、提交信息规范（Conventional Commits）
格式：`<type>(<scope>): <subject>`
- **type**：`feat` / `fix` / `docs` / `style` / `refactor` / `perf` / `test` / `chore`
- **scope**：模块名，如 `ai` / `attendance` / `finance` / `miniapp` / `registration`
- **subject**：简短中文，动词开头，结尾不加句号

示例：
- `feat(ai): AI 学习报告支持导出 PDF`
- `fix(attendance): 拦截未来日期登记考勤`
- `docs: 新增团队协作规范`
- `style(sidebar): 侧栏改为两级折叠菜单`

## 四、每次修改的标准流程（6 步）
```bash
# 1. 同步主干（每天开工先做）
git checkout main
git pull origin main

# 2. 新建功能分支
git checkout -b feature/<简短英文描述>

# 3. 开发并本地自测（浏览器预览）
python -m http.server 8139      # 打开 http://localhost:8139/index.html

# 4. 提交（小步多次提交，信息遵循规范）
git add -A
git commit -m "feat(scope): 说明改了什么"

# 5. 推送功能分支
git push -u origin feature/<简短英文描述>

# 6. 在 GitHub 发起 Pull Request → 至少 1 人评审 → 合并到 main → 删除该分支
```
合并后回到主干更新：
```bash
git checkout main
git pull origin main
```

## 五、Pull Request 规范
- 标题遵循提交规范，如 `feat(ai): 动作对比双屏同步播放`
- 描述包含：**改了什么 / 为什么改 / 如何自测 / UI 改动的截图**
- 建议使用 **Squash merge**，保持 `main` 历史整洁
- 不要合并自己未经评审的 PR

## 六、冲突处理
- push 前先 `git pull origin main`（或 `git pull --rebase`）减少冲突
- 出现冲突：打开冲突文件，保留正确内容并删除 `<<<<<<<` / `=======` / `>>>>>>>` 标记，然后：
  ```bash
  git add <冲突文件>
  git commit
  git push
  ```
- 无法判断时及时沟通，**不要暴力覆盖他人代码**

## 七、本地环境
- 前端预览：项目根目录执行 `python -m http.server 8139`，访问 `http://localhost:8139/index.html`
- 后端：安装 Node 18+ 后 `node server/server.js`（默认端口 8088）
- `data/db.json` 是本地运行数据，已在 `.gitignore` 中排除，**切勿提交**

## 八、受保护分支设置（仓库管理员）
Settings → Branches → 为 `main` 添加保护规则：
- ✅ Require a pull request before merging
- ✅ Require approvals：1
- （可选）Require status checks to pass / Dismiss stale approvals