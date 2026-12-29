---
name: qdep
description: >-
  项目级部署技能（qdep），仅限用户主动显式提及时激活（输入 /qdep 或明确说「qdep」「用 qdep」「启动 qdep」）。用于将 the_milky_way 后端（backend）或前端（frontend / web）部署/更新至生产服务器 1.12.56.62，或执行 App（app）分架构打包与发布：服务器代码一律从 GitHub（git@github.com:Liu7i-67/the_milky_way.git）拉取 master 分支最新代码，仅当 .env 等未纳入 Git 版本控制的文件发生变动时才从本地单独上传；App 默认仅分架构打包至本地，特别说明「正式打包」时创建 GitHub Release 并上传产物。禁止自动触发：对话中仅出现部署、上线、发布、deploy、同步代码、重启服务、打包等普通表述时不得加载本技能，只有用户显式点名 qdep 时才激活。
---

# qdep（项目级手动部署技能）

本技能**仅对 `the_milky_way` 项目生效**，且**仅在用户主动点名 `qdep`（或 `/qdep`）时激活**。

## 按需读取子文档（重要）

请根据本次部署目标**仅读取对应的子文档**，不要一次性加载全部流程：

- **后端部署 / 更新（`backend`）**：仅读取 [backend.md](backend.md)
- **前端部署 / 更新（`frontend` → `web`）**：仅读取 [frontend.md](frontend.md)
- **App 打包 / 发布（`app`）**：仅读取 [app.md](app.md)
- **前后端同时部署**：分别读取 [backend.md](backend.md) 与 [frontend.md](frontend.md)，通常先部署后端再部署前端

## 核心同步策略

1. **代码同步（一律走 GitHub SSH）**
   - 服务器端直接通过 `git@github.com:Liu7i-67/the_milky_way.git` 拉取 **`master`** 分支最新代码，**不使用**本地打包 `tar`/`scp` 全量覆盖代码或构建产物。
   - 若涉及后端代码改动且本地未提交/未推送到 `origin/master`，先提醒用户确认是否推送（可建议用户自行使用 `/qgit`）。
   - 前端部署按 [frontend.md](frontend.md) 在本地构建至 `web/` 后通过 `qgit` 提交推送，再由服务器拉取。
2. **未纳入 Git 版本控制的文件（仅变动时单传）**
   - 仅当 `backend/.env` 等未入库配置文件发生变动时，才直接从本地将最新版本单独上传到服务器对应路径，并保持受限权限（`chmod 600`）。
   - 未变动时不要重复上传覆盖服务器上的 `.env`。

## 环境概览（`1.12.56.62`）

| 项目 | 值 |
| --- | --- |
| 服务器 / 用户 | `root@1.12.56.62`（OpenCloudOS 8.10，4 核 / 3.6 GiB / 40G 盘） |
| 本地 SSH 私钥 | `env\yinhe.pem`（使用临时受限权限副本连接，完成后立即删除） |
| 远端仓库目录 | `/home/qbb/github/the_milky_way`（`origin/master` 干净克隆） |
| 后端目录 / 端口 | `/home/qbb/github/the_milky_way/backend` / **`8607`**（PM2：`the_milky_way_backend`） |
| 前端产物 / 端口 | `/home/qbb/github/the_milky_way/web` / **`3607`**（宿主机 Nginx `/etc/nginx/conf.d/the_milky_way.conf`） |
| 雷池 WAF（SafeLine） | 统一接管公网 `80`/`443` 与 HTTPS（后台 `https://1.12.56.62:9443`），按域名反代至宿主机内部端口 |

## Windows SSH 临时私钥处理

Windows OpenSSH 会因 `env\yinhe.pem` 的默认 NTFS 权限过宽而拒绝加载。每次执行部署时**不要擅自修改仓库原文件 ACL**，改用临时副本并在任务结束时彻底删除：

```powershell
# 准备临时副本（放在会话 scratch 目录）
$tmpKey = "<scratch>/yinhe.pem"
if (Test-Path $tmpKey) { icacls $tmpKey /grant:r "${env:USERNAME}:F" | Out-Null; Remove-Item $tmpKey -Force }
Copy-Item -Path "env\yinhe.pem" -Destination $tmpKey -Force
icacls $tmpKey /inheritance:r | Out-Null
icacls $tmpKey /grant:r "${env:USERNAME}:R" | Out-Null

# 部署结束或失败退出前必须清理
if (Test-Path $tmpKey) { icacls $tmpKey /grant:r "${env:USERNAME}:F" | Out-Null; Remove-Item $tmpKey -Force }
```

## 通用禁止事项

- 禁止在未显式点名 `qdep` 时自动加载本技能。
- 禁止使用 `tar`/`scp` 绕过 Git 同步已纳入版本控制的代码或前端 `web/` 构建产物。
- 禁止影响服务器上的其他业务进程（`midway_app`、`rocom`、`qmcp_server`、`safeline-*`、`mysqld`）以及既有 Nginx 站点（`llylq.conf`、`rocom.conf`）。
- 禁止让宿主机 Nginx 监听 `80`/`443`（已被 `safeline-tengine` 占用），也不要执行 `systemctl restart nginx`（宿主机 Nginx 为独立运行进程，通过 `nginx -t && nginx -s reload` 重载）。
- 禁止擅自在生产环境执行 `npm run db:seed`、`npm run db:revert`、`docker compose down -v` 或 `git reset --hard` / `git push --force`。
- 禁止在输出、日志或回复中泄露 `.env`、私钥、Token 等敏感信息，禁止遗留临时私钥副本。
- 禁止未经用户确认修改服务器 `.env` 中的业务配置项（如 `TRUST_PROXY`、`CORS_ORIGINS`、`JWT_SECRET` 等）。
