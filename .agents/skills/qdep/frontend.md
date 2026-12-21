# qdep 前端部署子文档（`frontend` → `web`）

仅在需要部署或更新 `the_milky_way` Web 前端时读取本文档。通用策略、临时私钥处理与禁止事项见 [SKILL.md](SKILL.md)。

## 前端环境信息

| 项目 | 值 |
| --- | --- |
| 本地源码目录 | `frontend/`（Rsbuild + React 19 + Tailwind CSS 4 + Ant Design 6） |
| 构建输出目录 | `web/`（仓库根目录，由 `frontend/rsbuild.config.ts` 的 `output.distPath.root: '../web'` 控制） |
| 远端托管目录 | `/home/qbb/github/the_milky_way/web` |
| 宿主机 Nginx 配置 | `/etc/nginx/conf.d/the_milky_way.conf`（仅监听内部 HTTP 端口 **`3607`**） |
| HTTPS / 反代 | 由用户在 **雷池 WAF（SafeLine）** 自行配置域名与 HTTPS（上游指向 `http://10.1.0.8:3607`） |
| 生产接口地址 | 通过本地未入库的 `frontend/.env.production` 配置 `PUBLIC_API_BASE_URL`（如 `https://api.llylq.cn`） |

> **宿主机 Nginx 运行说明**：服务器上的 `80`/`443` 由 `safeline-tengine` 占用；宿主机 `nginx` 主进程（PID 位于 `/run/nginx.pid`）独立托管非 `80`/`443` 的内部静态/反代端口（含旧版 `6007` 的 `llylq.conf`、`6108` 的 `rocom.conf` 及本项目 `3607` 的 `the_milky_way.conf`）。变更 Nginx 配置时使用 `nginx -t && nginx -s reload`，**不要**执行 `systemctl restart nginx`，也**不要**修改 `llylq.conf` 与 `rocom.conf`。

## 标准部署流程

1. **本地构建前端产物到 `web/`**
   - 检查 `frontend/.env.production`（未纳入 Git，确认 `PUBLIC_API_BASE_URL` 指向生产后端域名，避免构建产物在独立前端域名下请求空前缀 `/api` 导致 404）。
   - 进入 `frontend/` 目录运行构建：
     ```powershell
     Set-Location frontend; pnpm build; Set-Location ..
     ```
   - 校验构建产物：`web/index.html` 与 `web/static/` 均已生成，且产物内不含异常敏感信息。

2. **运行 `qgit` 技能提交并推送到线上仓库**
   - 激活并严格遵循 [qgit](../qgit/SKILL.md) 流程，将最新 `web/` 产物及相关改动提交并推送到远端当前分支（`origin/master`）。
   - 注意：`qgit` 要求在 `git add -A` 之前先执行 `task-time-tracker` 的 `finish`，且提交推送后禁止再次修改 `docs/time.json`。

3. **服务器端拉取最新代码**
   - 按 [SKILL.md](SKILL.md) 准备临时私钥 `$tmpKey` 后，在服务器拉取 `origin/master`：
     ```bash
     set -e
     cd /home/qbb/github/the_milky_way
     BEFORE_REV=$(git rev-parse HEAD)
     git pull --ff-only origin master
     AFTER_REV=$(git rev-parse HEAD)
     echo "Updated: $BEFORE_REV -> $AFTER_REV"
     ls -la /home/qbb/github/the_milky_way/web
     ```

4. **校验前端托管与清理临时私钥**
   - 确认 `3607` 端口监听正常且返回 `index.html`：
     ```bash
     ss -tlnp | grep -E ":3607\b"
     curl -sS -o /dev/null -w "HTTP %{http_code}\n" http://127.0.0.1:3607/
     ```
   - 无论成功或失败，都必须恢复 ACL 并删除本地临时 `yinhe.pem` 副本。
   - 向用户简洁汇报：本地构建结果、`qgit` 提交哈希与推送状态、服务器拉取版本（`BEFORE -> AFTER`）、`3607` 端口与 HTTP 校验结果。
   - 若用户绑定了新的前端公网域名，提醒用户确认该域名已加入服务器 `backend/.env` 的 `CORS_ORIGINS` 白名单并重启后端（勿擅自代改 `.env`）。

## Nginx 配置参考（首次部署或需变更时）

`/etc/nginx/conf.d/the_milky_way.conf` 参考模板（更改后执行 `nginx -t && nginx -s reload`）：

```nginx
server {
    listen       3607;
    server_name  localhost;

    # 根目录指向仓库拉取的前端构建产物
    root   /home/qbb/github/the_milky_way/web;

    # 启用 gzip 压缩文本与静态资源
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/xml+rss text/javascript image/svg+xml;
    gzip_min_length 1k;
    gzip_vary on;
    gzip_proxied any;
    gzip_buffers 16 8k;
    gzip_http_version 1.1;
    gzip_comp_level 6;

    # index.html 禁止缓存，确保发版后立即生效
    location = /index.html {
        add_header Cache-Control "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0";
        add_header Pragma "no-cache";
        expires -1;
    }

    # SPA 前端路由回退至 index.html
    location / {
        index  index.html;
        try_files $uri $uri/ /index.html;
    }

    # 带 hash 的静态资源开启长期强缓存
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff2?)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    error_page   500 502 503 504  /50x.html;
    location = /50x.html {
        root   /usr/share/nginx/html;
    }
}
```
