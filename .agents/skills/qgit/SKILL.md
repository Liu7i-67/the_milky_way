---
name: qgit
description: >-
  项目级 Git 一键提交与推送技能（qgit），仅限用户主动显式提及时激活（输入 /qgit 或明确说「qgit」「用 qgit」）。默认行为：暂存当前仓库所有变动（git add -A），根据改动生成简明提交信息执行 commit，并 push 到远端当前分支。禁止自动触发：对话中仅出现提交、commit、push、保存代码等普通表述时不得加载本技能，只有用户明确点名 qgit 时才激活。
---

# qgit（项目级 Git 一键提交推送）

本技能**仅对 `the_milky_way` 项目生效**，且**仅在用户主动点名 `qgit`（或 `/qgit`）时激活**。

## 默认行为

将当前仓库的**所有变动**执行：`stage all → commit → push`。

## 执行步骤

1. **检查仓库状态**
   ```powershell
   git status -s
   git branch --show-current
   ```
   - 若没有任何变动（工作区与暂存区均干净），直接提示用户“当前无变动需要提交”并结束，不要创建空提交。
   - 若发现疑似敏感文件（如未忽略的 `.env`、私钥、凭证等）出现在待提交列表中，先暂停并向用户确认。

2. **查看改动摘要并生成提交信息**
   ```powershell
   git diff --stat
   ```
   - 若用户已指定提交信息，优先使用用户提供的信息。
   - 否则根据实际改动内容生成一条简明、准确的提交信息，**备注内容必须使用简体中文**（可保留 `feat:` / `fix:` / `docs:` / `chore:` 等前缀，前缀后的描述必须为简体中文，例如 `chore: 新增任务工时记录技能与工时面板`）。

3. **暂存全部变动并提交、推送**（Windows PowerShell 5.1 语法）
   ```powershell
   git add -A; if ($LASTEXITCODE -eq 0) { git commit -m "<提交信息>" }; if ($LASTEXITCODE -eq 0) { git push }
   ```
   - 若当前分支尚未设置上游分支，改用 `git push -u origin <当前分支>`。

4. **输出简洁结果**
   - 报告：分支名、提交哈希（`git rev-parse --short HEAD`）、提交信息、推送结果。
   - 若 `commit` 或 `push` 失败，原样报告错误信息并停止，**禁止**擅自执行 `git push --force`、`git reset --hard` 或跳过钩子（`--no-verify`）。
