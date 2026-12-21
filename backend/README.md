# The Milky Way Backend

基于 **NestJS 12 (ESM)** + **TypeORM 1.1** + **PostgreSQL 16** 重构的家庭多端后端服务。

## 相比原 MidwayJS 服务的核心改进

| 维度 | 原 MidwayJS (MySQL) | 重构版 NestJS 12 (PostgreSQL) |
|------|---------------------|-------------------------------|
| 密码存储 | 明文比对 | `@nestjs/authentication` `PasswordHasher`（scrypt，防枚举恒定时间校验 + 自动升级 rehash） |
| 令牌机制 | JWT 无用户 `sub`，信任请求头 `user` | 短效 Access Token（15m）+ PostgreSQL 持久化轮换 Refresh Token（30d，重放检测吊销令牌家族） |
| 第三方登录 | 硬编码 AppID/Secret，字段写死 `mini_program_id` | 环境变量配置 + `user_identities` 多平台通用绑定表（支持微信/App/Apple/GitHub 拓展） |
| 权限控制 | 分散手写 `privilege_level` | `@nestjs/authorization` 声明式策略（`UserPolicy` / `FamilyPolicy`），默认拒绝 |
| 主键与时间 | 自增 int / timestamp | PostgreSQL `uuid` + UTC `timestamptz` |
| 家庭管理 | 仅有 misc/note，缺少 CRUD 与成员管理 | 完整家庭 CRUD、成员角色体系（owner/admin/member/guest）、邀请码加入、所有权转让、JSONB 设置 |
| 校验与文档 | 无统一运行时校验 | `zod` + `StandardSchemaValidationPipe` + OpenAPI (`/docs`) |
| 数据一致性 | 先查后插、易竞态 | `synchronize: false` + 显式迁移 + 唯一约束映射 `409` + 事务与原子条件更新 |
| 可观测与运维 | 无探针 | `/health`、`/ready`（Terminus）、`X-Request-Id`、JSON 结构化日志脱敏、分级限流 |

## 目录结构

```text
backend/
├── docker-compose.yml            # 本地 PostgreSQL 16
├── .env.example                  # 环境变量模板
├── src/
│   ├── main.ts                   # 应用入口（JSON 日志、优雅关机、keepAliveTimeout）
│   ├── app.setup.ts              # main.ts 与测试共用的 HTTP 配置（前缀/版本/CORS/Swagger/异常过滤）
│   ├── app.module.ts             # 根模块（严格按顺序注册 Auth -> Authz -> RateLimit）
│   ├── config/env.schema.ts      # Zod 启动期环境变量校验
│   ├── common/                   # PG 错误映射、异常过滤器、RequestId 中间件、领域类型、分页 Schema
│   ├── database/
│   │   ├── entities/             # 9 张核心表实体（含 refresh token 持久化表）
│   │   ├── migrations/           # 初始建表迁移（InitAuthAndFamilies）
│   │   ├── data-source.ts        # TypeORM CLI DataSource
│   │   └── seed.ts               # 可选管理员初始化脚本
│   ├── auth/                     # 登录/注册/刷新/登出/微信登录绑定/身份解绑
│   ├── users/                    # 个人资料/改密/偏好设置/管理员账号管理
│   ├── families/                 # 家庭 CRUD/成员管理/所有权转让/邀请码/家庭设置
│   ├── rate-limit/               # 登录用户按 userId、匿名按 IP 限流
│   └── health/                   # /health（liveness）与 /ready（readiness）
└── test/                         # Vitest E2E 测试
```

## 快速开始

```bash
# 1. 复制环境变量并生成 >= 32 字节的 JWT_SECRET
cp .env.example .env

# 2. 启动 PostgreSQL（Docker）
docker compose up -d

# 3. 构建并执行迁移
npm run build
node --env-file=.env ./node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js

# 4. 可选：初始化管理员账号（需在 .env 中设置 SEED_ADMIN_PASSWORD）
node --env-file=.env dist/database/seed.js

# 5. 开发启动
node --env-file=.env ./node_modules/@nestjs/cli/bin/nest.js start --watch
```

启动后访问：
- Liveness: `http://localhost:8007/health`
- Readiness: `http://localhost:8007/ready`
- Swagger UI（非生产）: `http://localhost:8007/docs`
- OpenAPI JSON（非生产）: `http://localhost:8007/docs-json`

## API 概览（`/api/v1`）

### 认证 `/api/v1/auth`
- `POST /register` — 注册账号（可选 `initialFamilyName` 一并创建默认家庭）
- `POST /login` — 用户名密码登录（200，返回 Token 对、用户信息、所属家庭）
- `POST /refresh` — 使用 Refresh Token 轮换新令牌对（200）
- `POST /logout` — 吊销当前 Refresh Token（204）
- `POST /logout-all` — 吊销当前用户所有设备令牌（204，需登录）
- `GET /me` — 获取当前用户信息、已绑定身份与所属家庭（需登录）
- `POST /wechat/login` — 微信小程序登录（需配置 `WECHAT_APP_ID` / `WECHAT_APP_SECRET`）
- `POST /wechat/login-and-bind` — 账号密码校验并首次绑定微信
- `POST /wechat/bind` — 已登录用户绑定微信（需登录）
- `DELETE /identities/:provider` — 解绑第三方登录方式（需登录，防止解绑最后一种方式）

### 账号管理 `/api/v1/users`
- `GET /me` / `PATCH /me` — 查询/修改本人资料
- `PATCH /me/password` — 修改密码并吊销所有既有令牌（204）
- `GET/PUT/DELETE /me/preferences[/:key]` — 个人偏好设置（替代原 `user_misc_info`）
- 管理员接口（`role === 'admin'`）：`GET /users`（游标分页）、`POST /users`、`GET /users/:id`、`PATCH /users/:id`、`POST /users/:id/reset-password`

### 家庭管理 `/api/v1/families`
- `POST /families` — 创建家庭（事务内创建家庭并将创建者设为 `owner`）
- `GET /families` — 我的家庭列表（含本人角色与成员数）
- `POST /families/join` — 通过邀请码加入家庭（原子条件递增 `used_count`）
- `GET/PATCH/DELETE /families/:familyId` — 家庭详情/编辑/停用
- `POST /families/:familyId/touch` — 记录最近访问家庭时间（用于切换当前家庭）
- `GET/POST /families/:familyId/members` — 成员列表/添加成员
- `PATCH/DELETE /families/:familyId/members/:userId` — 修改角色或备注名/移除或退出（阻止移除或降级最后一位 `owner`）
- `POST /families/:familyId/transfer-ownership` — 事务内转让家庭所有权
- `GET/POST /families/:familyId/invitations`、`DELETE /families/:familyId/invitations/:invitationId` — 邀请码管理
- `GET/PUT/DELETE /families/:familyId/settings[/:key]` — 家庭设置（替代原 `family_misc_info`）

## 常用命令

```bash
npm run build     # TypeScript 编译
npm run lint      # oxlint 静态与类型检查
npm test          # Vitest 单元测试
npm run test:e2e  # Vitest E2E 测试
npm run start:prod # 生产启动（node dist/main.js）
```
