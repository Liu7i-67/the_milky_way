---
name: qgit
description: >-
  项目级 Git 一键提交与推送技能（qgit），仅限用户主动显式提及时激活（输入 /qgit 或明确说「qgit」「用 qgit」）。默认行为：暂存当前仓库所有变动（git add -A），根据改动生成简明提交信息执行 commit，并 push 到远端当前分支；若当前对话或工作区处于非主分支或独立 worktree 中，先询问用户是否需要合并回主分支并清理 worktree/分支。禁止自动触发：对话中仅出现提交、commit、push、保存代码等普通表述时不得加载本技能，只有用户明确点名 qgit 时才激活。
---

# qgit（项目级 Git 一键提交推送）

本技能**仅对 `the_milky_way` 项目生效**，且**仅在用户主动点名 `qgit`（或 `/qgit`）时激活**。

## 默认行为

将当前仓库的**所有变动**执行：`stage all → commit → push`。

## 执行步骤

1. **检测分支 / worktree 上下文与仓库状态**
   ```powershell
   git rev-parse --git-dir
   git rev-parse --git-common-dir
   git worktree list
   git branch --show-current
   git status -s
   ```
   - **分支 / worktree 判断与询问（重要）**：
     - 满足以下任一条件时视为处于非默认分支或独立 worktree 上下文：
       - `git rev-parse --git-dir` 与 `git rev-parse --git-common-dir` 输出不一致（当前目录在 linked worktree 中）；
       - 当前分支不是主分支（如非 `master` / `main`）；
       - 当前对话刚刚在某个独立分支或 linked worktree 中完成了开发/改动（即使 shell 默认目录仍在主仓）。
     - 命中上述任一条件时，**必须先向用户询问是否需要合并并清理**（提供清晰选项，写明检测到的分支名、worktree 路径及目标主分支）：
       1. **合并到主分支并清理**（推荐）：提交当前分支/worktree 变动 → 切回主仓目标分支（如 `master`）执行合并（`git merge <分支名>`）并推送 → 清理该 worktree 与已合并分支（若主仓也存在未提交的 `docs/time.json` 等改动，一并纳入主仓提交后再推送）。
       2. **仅提交并推送当前分支**，保留 worktree 与分支，暂不合并清理。
       3. **仅处理当前主仓变动**，忽略该分支/worktree。
     - 未获得用户明确选择前，不得擅自合并、删除分支或移除 worktree。
   - 若确认无任何变动（工作区与暂存区均干净，且用户未要求合并/清理分支或 worktree），直接提示用户“当前无变动需要提交”并结束，不要创建空提交。
   - 若发现疑似敏感文件（如未忽略的 `.env`、私钥、凭证等）出现在待提交列表中，先暂停并向用户确认。

2. **查看改动摘要并生成提交信息**
   ```powershell
   git diff --stat
   ```
   - 若用户已指定提交信息，优先使用用户提供的信息。
   - 否则根据实际改动内容生成一条简明、准确的提交信息，**备注内容必须使用简体中文**（可保留 `feat:` / `fix:` / `docs:` / `chore:` 等前缀，前缀后的描述必须为简体中文，例如 `chore: 新增任务工时记录技能与工时面板`）。

3. **先结束本次任务的工时记录（避免推送后 `docs/time.json` 残留未提交）**
   - 若本次任务已激活 [task-time-tracker](../task-time-tracker/SKILL.md) 并记录了 `start`，**必须**在 `git add -A` **之前**先执行 `finish`：
     ```powershell
     python .agents/skills/task-time-tracker/scripts/record_time.py finish --id "<id>" --summary "<简短备注>"
     ```
   - 这样 `docs/time.json`（以及按日归档可能更新的 `docs/config.json`、`docs/time/YYYY-MM-DD.json`）会被一并纳入本次提交。
   - **严禁**在 `git commit` / `git push` 完成后再次调用 `record_time.py finish` 或修改 `docs/time.json`（避免推送后工作区永远残留一个未提交文件）。

4. **暂存全部变动并提交、推送**（Windows PowerShell 5.1 语法）
   ```powershell
   git add -A; if ($LASTEXITCODE -eq 0) { git commit -m "<提交信息>" }; if ($LASTEXITCODE -eq 0) { git push }
   ```
   - 若当前分支尚未设置上游分支，改用 `git push -u origin <当前分支>`。

5. **若用户选择「合并并清理」**
   - 先确认目标 worktree 分支已完成 `commit`（工作区干净）。
   - 在主仓执行合并并推送：
     ```powershell
     git merge --no-ff <分支名> -m "merge: 合并 <分支名> 至 <目标主分支>"
     ```
     - 若发生合并冲突，立即停止并原样报告冲突文件，**禁止**擅自 `git reset --hard` 或强制覆盖。
     - 若主仓本身有待提交改动（如 `docs/time.json`），先在主仓完成提交（合并前或按需处理避免阻塞 `git merge`），再执行 `git push`。
   - **安全清理 worktree（Windows 必查）**：
     - 移除 worktree 前，先检查其中是否存在指向主仓的目录联接（Junction，如 `frontend/node_modules`、`backend/node_modules`）；若存在，必须**仅删除联接本身**（如 `cmd /c rmdir "<junction路径>"`），严禁递归删除以免误删主仓依赖。
     - 再执行移除与分支清理：
       ```powershell
       git worktree remove "<worktree路径>"
       git branch -d <分支名>
       ```
     - 若该分支曾推送至远端，同时询问或按用户授权决定是否执行 `git push origin --delete <分支名>`；若 `git branch -d` 提示未完全合并，停止并向用户说明，禁止擅自改用 `-D`。

6. **校验工作区干净并输出简洁结果**
   - 执行 `git status -s`（若执行了清理，同时执行 `git worktree list`）确认推送后工作区为空（无残留未提交文件，特别是 `docs/time.json`）。
   - 报告：分支名、提交哈希（`git rev-parse --short HEAD`）、提交信息、推送结果（以及合并/worktree 清理结果，如有）。
   - 若 `commit`、`merge` 或 `push` 失败，原样报告错误信息并停止，**禁止**擅自执行 `git push --force`、`git reset --hard`、`git branch -D` 或跳过钩子（`--no-verify`）。
