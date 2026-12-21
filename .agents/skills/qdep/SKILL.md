---
name: qdep
description: >-
  项目级部署技能（qdep），仅限用户主动显式提及时激活（输入 /qdep 或明确说「qdep」「用 qdep」「启动 qdep」）。用于将 the_milky_way 后端（backend）部署/更新至生产服务器 1.12.56.62：代码一律通过服务器从 GitHub（git@github.com:Liu7i-67/the_milky_way.git）拉取 master 分支最新代码，仅当 .env 等未纳入 Git 版本控制的文件发生变动时才从本地单独上传。禁止自动触发：对话中仅出现部署、上线、发布、deploy、同步代码、重启服务等普通表述时不得加载本技能，只有用户显式点名 qdep 时才激活。
---

# qdep（项目级手动部署技能）

本技能**仅对 `the_milky_way` 项目生效**，且**仅在用户主动点名 `qdep`（或 `/qdep`）时激活**。

## 核心同步策略

1. **代码同步（一律走 GitHub SSH）**
   - 服务器端直接通过 `git@github.com:Liu7i-67/the_milky_way.git` 拉取 **`master`** 分支最新代码，**不使用**本地打包 `tar`/`scp` 全量覆盖代码。
   - 若本地存在尚未提交或尚未推送到 `origin/master` 的代码改动，先提醒用户确认是否推送（可建议用户自行使用 `/qgit`），**不要**擅自绕过 Git 上传覆盖服务器。
2. **未纳入 Git 版本控制的文件（仅变动时单传）**
   - 仅当 `backend/.env` 等未入库配置文件发生变动时，才直接从本地将最新版本单独上传到服务器对应路径，并保持受限权限（`chmod 600`）。
   - 未变动时不要重复上传覆盖服务器上的 `.env`。

## 环境信息（`1.12.56.62`）

| 项目 | 值 |
| --- | --- |
| 服务器 / 用户 | `root@1.12.56.62`（OpenCloudOS 8.10，4 核 / 3.6 GiB / 40G 盘） |
| 本地 SSH 私钥 | `env\yinhe.pem`（使用临时受限权限副本连接，完成后立即删除） |
| 远端仓库目录 | `/home/qbb/github/the_milky_way`（`origin/master` 干净克隆） |
| 后端工作目录 | `/home/qbb/github/the_milky_way/backend` |
| 服务端口 | **`8607`**（`0.0.0.0:8607`；**严禁占用 `8007`**，其属于旧版 `midway_app` / 雷池 `koa.llylq.cn`） |
| PM2 进程名 | `the_milky_way_backend`（勿动 `midway_app`、`rocom`、`qmcp_server` 及已停止的 `milky_nest_app`） |
| PostgreSQL 容器 | `the-milky-way-pg`（`postgres:16-alpine`，端口 `5432`，数据卷 `backend_pg_data`） |
| HTTPS / 反代 | 对外域名 **`https://api.llylq.cn`**，由 **雷池 WAF（SafeLine）** 统一接管（后台 `https://1.12.56.62:9443`，上游指向 `http://10.1.0.8:8607`）；**不要**启动宿主机 `nginx.service` |
| 健康检查接口 | 本机 `http://127.0.0.1:8607/health`、`http://127.0.0.1:8607/ready`；公网 `https://api.llylq.cn/health`、`https://api.llylq.cn/ready` |

> **Docker 镜像源提示**：服务器直连 Docker Hub 会超时。若需要重新拉取 `postgres:16-alpine`，优先从腾讯云镜像源拉取并重打标签：
> `docker pull mirror.ccs.tencentyun.com/library/postgres:16-alpine` → `docker tag mirror.ccs.tencentyun.com/library/postgres:16-alpine postgres:16-alpine`。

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

## 标准部署流程

1. **确认本次部署类型**
   - 明确本次属于以下哪种情形：
     - **仅代码更新**（`origin/master` 有新提交）；
     - **仅未入库文件更新**（如 `backend/.env`）；
     - **代码 + 未入库文件同时更新**。
   - 若涉及代码更新，先在本地检查 `git status -s -- backend/` 与 `git rev-list --count origin/master..HEAD`；若有未提交/未推送改动，先暂停并向用户确认。

2. **按需上传未纳入 Git 的文件**（仅在有变动时执行）
   ```powershell
   scp -i $tmpKey -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=no "backend\.env" root@1.12.56.62:/home/qbb/github/the_milky_way/backend/.env
   ssh -i $tmpKey -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=no root@1.12.56.62 "chmod 600 /home/qbb/github/the_milky_way/backend/.env"
   ```
   - 严禁在命令输出或回复中回显 `.env` 中的密码、`JWT_SECRET`、`WECHAT_APP_SECRET` 等敏感值。

3. **服务器拉取代码、安装依赖、构建与迁移**
   - 通过 SSH 管道传给远端 `bash` 时，建议先 `tr -d '\r'` 避免 Windows CRLF 导致脚本异常。
   ```bash
   set -e
   cd /home/qbb/github/the_milky_way

   # 记录拉取前的提交，用于判断依赖/迁移是否变化
   BEFORE_REV=$(git rev-parse HEAD)
   git pull --ff-only origin master
   AFTER_REV=$(git rev-parse HEAD)
   echo "Updated: $BEFORE_REV -> $AFTER_REV"

   cd backend

   # 确保 PostgreSQL 容器健康运行
   docker compose up -d
   for i in $(seq 1 30); do
     status=$(docker inspect -f '{{.State.Health.Status}}' the-milky-way-pg 2>/dev/null || echo "starting")
     if [ "$status" = "healthy" ]; then
       echo "PostgreSQL is healthy"
       break
     fi
     sleep 2
   done

   # package.json / package-lock.json 有变更或首次无 node_modules 时安装依赖
   if [ ! -d node_modules ] || { [ "$BEFORE_REV" != "$AFTER_REV" ] && git diff --name-only "$BEFORE_REV" "$AFTER_REV" | grep -qE '^backend/package(-lock)?\.json$'; }; then
     npm ci --no-audit --no-fund
   fi

   # 构建后端（仅代码有变更或 dist 不存在时）
   if [ ! -d dist ] || [ "$BEFORE_REV" != "$AFTER_REV" ]; then
     npm run build
   fi

   # 注意：data-source.ts 不会自动加载 .env，必须先 source .env 再执行迁移
   if [ "$BEFORE_REV" != "$AFTER_REV" ] && git diff --name-only "$BEFORE_REV" "$AFTER_REV" | grep -q '^backend/src/database/migrations/'; then
     set -a
     source .env
     set +a
     npm run db:migrate
   fi
   ```

4. **重启 PM2 服务并校验**
   ```bash
   cd /home/qbb/github/the_milky_way/backend
   NODE_ENV=production pm2 restart the_milky_way_backend --update-env
   sleep 3
   pm2 status the_milky_way_backend
   ss -tlnp | grep -E ":8607\b"
   curl -sS -w "\nHTTP %{http_code}\n" http://127.0.0.1:8607/health
   curl -sS -w "\nHTTP %{http_code}\n" http://127.0.0.1:8607/ready
   curl -sS -w "\nHTTP %{http_code}\n" https://api.llylq.cn/health
   pm2 logs the_milky_way_backend --nostream --lines 20 --err
   ```
   - 若 PM2 中尚无 `the_milky_way_backend`（例如全新环境），改用：
     `NODE_ENV=production pm2 start dist/main.js --name the_milky_way_backend --cwd /home/qbb/github/the_milky_way/backend --time && pm2 save`。

5. **清理临时私钥并汇报**
   - 无论成功或失败，都必须恢复 ACL 并删除本地临时 `yinhe.pem` 副本。
   - 向用户简洁汇报：
     - 拉取的提交变化（`BEFORE -> AFTER`）及是否上传了 `.env` 等未入库文件；
     - 是否执行了 `npm ci`、`npm run build`、`npm run db:migrate`；
     - PM2 状态、`8607` 端口监听、本机 `/health` 与 `/ready` 及公网 `https://api.llylq.cn/health` 返回码与异常日志摘要。

## 禁止事项

- 禁止在未显式点名 `qdep` 时自动加载本技能。
- 禁止使用 `tar`/`scp` 绕过 Git 同步已纳入版本控制的代码。
- 禁止影响服务器上的其他业务进程（`midway_app`、`rocom`、`qmcp_server`、`safeline-*`、`mysqld`）或启动宿主机 `nginx.service` 抢占 `80`/`443`。
- 禁止擅自在生产环境执行 `npm run db:seed`、`npm run db:revert`、`docker compose down -v` 或 `git reset --hard` / `git push --force`。
- 禁止在输出、日志或回复中泄露 `.env`、私钥、Token 等敏感信息，禁止遗留临时私钥副本。
- 禁止未经用户确认修改服务器 `.env` 中的业务配置项（如 `TRUST_PROXY`、`CORS_ORIGINS`、`JWT_SECRET` 等）。
