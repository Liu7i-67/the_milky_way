# 通用数据字典模块（前后端）实施方案

- 日期：2026-12-25
- 状态：待实施
- 涉及范围：`backend`（数据库迁移、实体、RBAC 菜单种子、`data-dict` 模块、单测）+ `frontend`（菜单注册、API、类型、数据字典工作区组件）
- 目标定位：**自包含、可交付零前置上下文的新对话直接按图施工**

---

## 1. 背景与目标

### 1.1 需求背景
为了支撑大量轻量级功能模块（下拉枚举、配置项、文案片段、标签、简单键值参数等），需要一套通用数据字典模块，使简单需求可直接写入数据字典表而无需反复新建业务表；同时通过预留可空 `family_id` 兼容未来的家庭私有字典场景。

### 1.2 实施目标
1. **数据库层**：新增 `data_dict_categories`（分类表）与 `data_dict_items`（字典项表）及幂等迁移脚本（含 `menu_modules` 注册 `'data_dict'`）。
2. **后端层**：
   - 新增 `DataDictModule`（Controller / Service / Schemas / Types / 单测），挂载路由 `/api/v1/data-dict/*`。
   - 实现字典项增、删、改、查（多条件筛选 + 分页/不分页）、启用/停用，以及只读的分类查询与家庭选项查询。
   - **事务原子维护分类生命周期**：新增/修改换入分类时不存在则自动创建；删除/修改移出分类时若无剩余字典项则原子删除空分类。
   - **严格权限边界**：通用接口 `/api/v1/data-dict/*` 全部通过现有 `@Can(UserPolicy, 'manage')` 严格限制仅超级管理员（`users.role === 'admin'`）可调用；`DataDictService` 保持纯粹无超管耦合，供后续业务模块直接注入复用。
3. **前端层**：
   - 在现有菜单与工作区体系内接入 `data_dict`（无 URL 路由），保持现有通用 RBAC 菜单/动作权限配置逻辑不做任何特殊改造。
   - 提供完整管理界面：工具栏、多条件筛选栏、分页/不分页切换表格、新建/编辑弹窗、启停与删除二次确认、无权限（403）友好兜底提示。

### 1.3 非目标（明确不做）
- **不改造现有 RBAC / 菜单权限聚合逻辑**（不隐藏、不特殊过滤 `data_dict` 在角色管理/权限管理中的勾选与展示，不引入新的权限机制）。
- **不提供字典分类的增、删、改接口**（分类完全由字典项的事务自动创建与回收）。
- **不修改既有业务模块**（`families`、`users`、`roles`、`permissions`、`auth` 的现有接口行为保持不变）。
- **不在本次引入前端新依赖**（不安装 `axios`、`react-router`、`@tanstack/react-query`、`dayjs`、`vitest` 等）。
- **不修改 `database.module.ts` 中历史遗漏的旧迁移注册**（仅在注意事项中提示，避免扩大改造面；若项目要求 `DB_MIGRATIONS_RUN=true` 自动跑本次迁移，再由执行方单独确认）。

---

## 2. 现状调研与代码依据

### 2.1 后端基线与可复用设施
- **技术栈**：NestJS 12 + TypeORM 1.1 + PostgreSQL（`pg`）+ Zod 4 + Vitest 4，**纯 ESM**（`backend/package.json`、`backend/AGENTS.md:28-30`）。
- **实体基类**：`backend/src/database/entities/base.entity.ts:10-23` 提供 `BaseEntity`（`id` UUID `gen_random_uuid()`、`createdAt` → `created_at` `timestamptz`、`updatedAt` → `updated_at` `timestamptz`）。
- **实体注册**：`backend/src/database/entities/index.ts:1-58` 导出全部实体与 `ALL_ENTITIES` 数组，被 `backend/src/database/data-source.ts:26` 与 `backend/src/database/database.module.ts:32` 消费。
- **迁移基线**：`synchronize: false`（`data-source.ts:34`、`database.module.ts:35`），当前最新迁移为 `1766330000000-AddPermissionActions.ts`。
  - **发现的不一致坑点**：`backend/src/database/data-source.ts:4-8,27-33`（CLI `npm run db:migrate`）已注册全部 5 个迁移，但 `backend/src/database/database.module.ts:6-7,33`（`DB_MIGRATIONS_RUN=true` 启动自动迁移）**仅注册了前 2 个迁移**。
  - **动态遍历种子坑点**：`backend/src/database/migrations/1766300000000-AddRbacAndMenuAccess.ts:2,173` 直接遍历 `SEED_MENU_MODULES` 写入 `menu_modules`。因此在全新库执行全部迁移时，新加入 `SEED_MENU_MODULES` 的模块会在 `1766300000000` 写入，再被新迁移的 `INSERT ... ON CONFLICT ("code") DO UPDATE` 幂等覆盖；在存量库上则由新迁移负责写入。
- **种子脚本**：`backend/src/database/seed.ts:6-42` 仅幂等创建 `users.role === 'admin'` 的管理员账号，**不同步** `menu_modules`；`super_admin` 权限由 `RbacService.getUserAccessContext`（`backend/src/rbac/rbac.service.ts:196-237`）与 `listUsersWithAccess`（`rbac.service.ts:740-767`）对 `users.role === 'admin'` 动态赋予全部已启用模块及 `getModuleActions(code)` 动作。
- **全局管道与前缀**：`backend/src/app.setup.ts:46-56`
  - 全局前缀 `api` + `VersioningType.URI` + `defaultVersion: '1'` → 路由形如 `/api/v1/<path>`。
  - 全局 `StandardSchemaValidationPipe()`，支持 Zod `@Body({ schema })`、`@Query({ schema })`、`@Param('id', { schema })`。
  - 全局 `GlobalHttpExceptionFilter` 统一输出 `{ statusCode, error, message, requestId?, path, timestamp }`。
  - 非生产环境自动挂载 Swagger（`/docs`）。
- **模块导入顺序约束**：`backend/src/app.module.ts:21` 注释明确 `AuthenticationModule.forRootAsync(...)` 必须在 `AuthorizationModule.forRoot()` 和 `RateLimitModule` 之前；新业务模块追加在 `AppModule.imports` 末尾即可。
- **超管策略复用**：
  - `backend/src/users/user.policy.ts:4-18` 定义 `UserPolicy`，`manage()` 判断 `user?.role === 'admin'`。
  - `backend/src/users/users.module.ts:24-25` 已导出 `UserPolicy`。
  - 既有跨模块复用先例：`backend/src/auth/auth.module.ts:22` 导入 `UsersModule`，`backend/src/auth/auth.controller.ts:16,42` 使用 `@Can(UserPolicy, 'manage')`。
- **RBAC 单点事实来源**：
  - `backend/src/rbac/rbac.constants.ts:30` `MODULE_ACTION_DEFINITIONS`
  - `backend/src/rbac/rbac.constants.ts:63` `getModuleActions(moduleCode)`
  - `backend/src/rbac/rbac.constants.ts:67` `SEED_MENU_MODULES`
  - 后端测试无硬编码引用 `SEED_MENU_MODULES` / `MODULE_ACTION_DEFINITIONS`；前端 `PermissionManagementPanel.tsx:215,283-346` 动态读取接口返回的 `availableActions`。
- **家庭删除现状（关键）**：
  - `backend/src/families/families.service.ts:138-144` 与 `families.repository.ts:139-145`：`deleteFamily` 执行的是**软停用** `UPDATE families SET is_active = false`，不是物理 `DELETE`。
  - 物理删除家庭行（如运维 SQL）时才会触发外键 `ON DELETE CASCADE` / `ON DELETE RESTRICT`。
- **通用错误工具与分页**：
  - `backend/src/common/errors/pg-errors.ts:17-31`：`isUniqueViolation`（`23505`）、`isForeignKeyViolation`（`23503`）、`isInvalidUuidError`（`22P02`）、`getConstraintName`。
  - `backend/src/common/schemas/pagination.schema.ts:3`：`uuidSchema = z.uuid()`。
- **验证命令**（`backend/package.json:10-25`）：`npm test`（Vitest）、`npm run test:e2e`、`npm run lint`（`oxlint --type-aware src/ test/`）、`npm run build`（`nest build`）、`npm run db:migrate`、`npm run db:revert`。

### 2.2 前端基线与接线点
- **技术栈**：React `^19.3.1` + Ant Design `^6.7.4` + Lucide React `^1.94.0` + Zustand `^5.1.0` + Tailwind CSS `^4.3.5` + **Rsbuild `^2.3.10`**（非 Vite）+ TypeScript `^5.9.3`（`frontend/package.json:13-28`）。
- **无 `react-router` / 无 `axios` / 无 `@tanstack/react-query` / 无直接 `dayjs` 依赖**；产物输出到仓库根目录 `../web` 且 `cleanDistPath: true`（`frontend/rsbuild.config.ts:41-47`）。
- **无 `lint` / `test` 脚本**；仅有 `npm run typecheck`（`tsc --noEmit`，strict 模式）与 `npm run build`（`rsbuild build`）（`frontend/package.json:6-11`、`frontend/tsconfig.json:8-17`）。
- **菜单与图标接线点**（`frontend/src/constants/systemModules.ts`）：
  - `BookOpen` 当前**尚未导入/注册**（全量搜索零命中），需导入并加入 `MODULE_ICON_MAP`（lines 1-46）。
  - `IMPLEMENTED_MODULE_IDS`（line 85）**必须**加入 `'data_dict'`（否则 `App.tsx:180` 拦截点击）。
  - `SYSTEM_MODULES` 兜底数组（lines 92-125）**必须**补充 `data_dict` 配置。
  - `MODULE_CUSTOM_ICON_MAP`（lines 49-54）可选：不配 PNG 时自动回退为 Lucide 图标 + `gradient` / `glow` 背景（`SystemMenuPanel.tsx:346-352,421-427`）。
- **面板路由渲染点**：`frontend/src/components/menu/SystemMenuPanel.tsx:295-303` 当前默认 `else` 分支渲染 `PermissionManagementPanel`，**必须**新增 `activeModuleId === 'data_dict' ? <DataDictPanel timeMode={timeMode} /> : ...`。
- **请求封装**：`frontend/src/api/client.ts:146-222` 提供 `apiRequest<T>`（自动注入 Bearer token、401 单飞刷新、204 返回 `undefined`、统一抛 `ApiError`、`formatApiErrorMessage` 转中文）。参数拼接采用手写 `new URLSearchParams()`（参考 `frontend/src/api/users.ts:16-41`）。
- **权限判断**：`useAuthStore((s) => s.hasPermission)`（`frontend/src/stores/useAuthStore.ts:154-175`），超管直接返回 `true`。
- **UI 既有规范**：
  - 所有管理面板接收 `timeMode: TimeMode` 并适配昼夜磨砂卡片风格。
  - 筛选栏采用 `draftFilters` 与 `appliedFilters` 分离（回车或点击「查询」生效，「重置」清空），防竞态采用递增 `reqIdRef`（参考 `UsersManagementPanel.tsx:77,93,109`）。
  - 弹窗统一使用 `<Modal destroyOnHidden>`（不使用 `<Drawer>`）；危险/启停操作用 `<Popconfirm>`；表单布尔开关用 `<Switch checkedChildren="启用" unCheckedChildren="停用" />`。
  - **可搜索 `<Select>` 必须设置 `optionFilterProp="label"`**（`AGENTS.md` 强制要求）。
  - 403 兜底参考 `UsersManagementPanel.tsx:124-127,361-387`（`<Result>` + `ShieldAlert`）。
  - 人员下拉可直接复用 `fetchUsers`（`frontend/src/api/users.ts:16`，`GET /api/v1/users` 本身也是 `@Can(UserPolicy, 'manage')`，仅超管可调，需配合远程 `search` 解决 >100 账号场景）。
  - 家庭下拉**不可**直接只靠 `fetchMyFamilies`（`GET /api/v1/families` 仅返回当前超管**所属**家庭，看不到全库其他家庭），因此本方案在后端新增只读接口 `GET /api/v1/data-dict/families`。
  - `DatePicker.RangePicker` 当前在 `frontend/src` 中零命中；如需使用，切勿直接 `import dayjs from 'dayjs'`（避免引用未声明的传递依赖）。

---

## 3. 已确认的决策与前提假设

### 3.1 用户已确认决策
1. **作用域**：预留可空 `family_id` 字段（`NULL` 表示系统全局字典；非空表示家庭私有字典）。
2. **参数值格式**：`value` 使用纯文本（`text`）。
3. **重名与排序**：同一分类内不允许出现同名 `title`（`UNIQUE (category_id, title)`）；新增 `sort_order` 字段（整数，默认 `0`，越小越靠前）。
4. **分类表策略**：不提供分类增、删、改接口，仅提供查询接口；新增/修改换入分类不存在时自动创建，删除/修改移出分类无数据后自动删除。
5. **权限边界**：
   - 后端通用接口 `/api/v1/data-dict/*` **必须**使用 `@Can(UserPolicy, 'manage')` 严格校验 `users.role === 'admin'`（非超管一律 `403`）。
   - RBAC 与前端界面权限展示**保持现有通用配置逻辑不变**（按常规在 `menu_modules` 与 `MODULE_ACTION_DEFINITIONS` 注册 `data_dict`），不新增权限机制。
   - `DataDictService` 保持纯粹无超管耦合，供后续其他业务模块直接注入并按各自的 `familyId` 与业务规则单独封装接口。
6. **开发范围**：前后端一起实现。

### 3.2 前提假设
- 现有 PostgreSQL 版本 ≥ 13（使用 `gen_random_uuid()`，项目 `InitAuthAndFamilies` 迁移已依赖该能力）；为兼容全版本 PostgreSQL，分类唯一约束采用**部分唯一索引**而非 PG 15+ 的 `NULLS NOT DISTINCT`。
- 通用字典不分页查询上限默认为 `1000` 条，并显式返回 `truncated: boolean` 提醒前端是否被截断。
- 前端仅使用 `data-dict` 专属家庭下拉接口（`GET /api/v1/data-dict/families`）以覆盖全库家庭；人员筛选复用 `fetchUsers`（带远程搜索）。

---

## 4. 总体设计方案

### 4.1 架构分层

```mermaid
flowchart TB
  subgraph FE["Frontend (React 19 + Antd 6 + Rsbuild)"]
    Menu["SystemMenuPanel (通用 RBAC 菜单渲染)"]
    Panel["DataDictPanel + FilterBar + ItemModal"]
    Api["api/dataDict.ts + api/users.ts"]
    Menu --> Panel --> Api
  end

  subgraph BE["Backend (NestJS 12 + TypeORM + PostgreSQL)"]
    Ctrl["DataDictController\n/api/v1/data-dict/*\n@Can(UserPolicy, 'manage') 仅超管"]
    FutureCtrl["后续业务模块 Controller\n强制 familyId + 成员校验 + 固定 categoryName"]
    Svc["DataDictService\n纯领域/事务服务（无超管耦合）"]
    Repo["TypeORM DataSource / Repositories"]
    DB[("PostgreSQL\ndata_dict_categories\ndata_dict_items")]

    Ctrl --> Svc
    FutureCtrl -.后续复用.-> Svc
    Svc --> Repo --> DB
  end

  Api -->|HTTPS + Bearer JWT| Ctrl
```

### 4.2 分类自动创建与回收事务流程

```mermaid
sequenceDiagram
  participant C as DataDictController
  participant S as DataDictService
  participant DB as PostgreSQL (Transaction)

  Note over C,DB: 新增字典项 createItem
  C->>S: createItem(actorId, input)
  S->>DB: BEGIN
  S->>DB: 校验 familyId 存在（若非空）
  S->>DB: INSERT INTO data_dict_categories (family_id, name) VALUES ($1,$2) ON CONFLICT DO NOTHING
  S->>DB: SELECT id FROM data_dict_categories WHERE name=$2 AND (family_id=$1 OR ($1 IS NULL AND family_id IS NULL))
  S->>DB: INSERT INTO data_dict_items (...) VALUES (...)
  alt 命中 uq_data_dict_items_category_title (23505)
    S->>DB: ROLLBACK -> 409 Conflict
  else 成功
    S->>DB: COMMIT -> 返回完整 DTO
  end

  Note over C,DB: 修改字典项 updateItem（含切换分类）
  C->>S: updateItem(actorId, id, input)
  S->>DB: BEGIN
  S->>DB: SELECT item FOR UPDATE (familyId 不可变)
  opt categoryName 有变化
    S->>DB: upsert 新分类（同 scope）获取 newCategoryId
    S->>DB: UPDATE data_dict_items SET category_id=newCategoryId, ...
    S->>DB: DELETE FROM data_dict_categories WHERE id=oldCategoryId AND NOT EXISTS (SELECT 1 FROM data_dict_items WHERE category_id=oldCategoryId)
  end
  S->>DB: COMMIT -> 返回完整 DTO

  Note over C,DB: 删除字典项 deleteItem
  C->>S: deleteItem(id)
  S->>DB: BEGIN
  S->>DB: SELECT category_id FROM data_dict_items WHERE id=$1 FOR UPDATE
  S->>DB: DELETE FROM data_dict_items WHERE id=$1
  S->>DB: DELETE FROM data_dict_categories WHERE id=category_id AND NOT EXISTS (SELECT 1 FROM data_dict_items WHERE category_id=category_id)
  S->>DB: COMMIT -> 204 No Content
```

### 4.3 关键取舍
1. **部分唯一索引 vs `NULLS NOT DISTINCT`**：使用两条 partial unique index（`WHERE family_id IS NULL` 与 `WHERE family_id IS NOT NULL`），兼容 PG 12/13/14/15/16/17 全版本，也便于在迁移和排障时清晰定位。
2. **新增 `GET /api/v1/data-dict/families`**：避免改动存量 `GET /api/v1/families` 的语义，让超管在字典模块内可以筛选和管理任意家庭（包含超管自己未加入的家庭、以及标注已停用家庭）的私有字典。
3. **编辑字典项时禁止修改 `familyId`**：防止误操作跨家庭/全局迁移导致数据泄露或分类约束混乱；确需跨作用域迁移应删除后重建。
4. **启用/停用拆分为独立接口 `PATCH /api/v1/data-dict/items/:id/status`**：与 `toggle_status` 动作定义一一对应，同时 `PATCH /items/:id` 仍可选传 `isEnabled` 方便完整表单编辑（因两者都在超管门禁下，无额外越权风险）。
5. **物理删除家庭外键处理**：由于业务 `FamiliesService.deleteFamily` 是软停用（`is_active = false`），常规操作不会触发 FK 级联。为防止运维 SQL 物理删家庭时两条 `CASCADE` 路径与 `category_id ON DELETE RESTRICT` 产生删除顺序冲突，**`data_dict_categories.family_id` 使用 `ON DELETE CASCADE`、`data_dict_items.family_id` 使用 `ON DELETE CASCADE`、`data_dict_items.category_id` 使用 `ON DELETE RESTRICT` 且在备注中明确：运维如需物理删除 `families` 行，应先删除该家庭的 `data_dict_items` 再删 `families`**（或由后续需要物理删家庭的业务事务先删 items）。

---

## 5. 详细改动清单

### 5.1 后端数据库与迁移

#### A. 新增实体 `backend/src/database/entities/data-dict-category.entity.ts`（新增）
> 严格遵守 `AGENTS.md`：类与**每个字段**必须有简体中文 `/** ... */` JSDoc 注释；相对导入带 `.js` 后缀。

表名：`data_dict_categories`（继承 `BaseEntity`）

| DB 列名 | TS 属性 | 类型 | 可空 | 默认值 | 约束 / 索引 | 说明 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `id` | `uuid` | 否 | `gen_random_uuid()` | PK | 继承 `BaseEntity` |
| `family_id` | `familyId` | `uuid` | 是 | `NULL` | FK → `families.id` (`ON DELETE CASCADE`)、`idx_data_dict_categories_family_id` | 所属家庭 ID：`NULL` 表示系统全局分类，非空表示家庭私有分类 |
| `name` | `name` | `varchar(100)` | 否 | — | 部分唯一索引（见下） | 分类名称（写入前 `trim()` 去首尾空格） |
| `created_at` | `createdAt` | `timestamptz` | 否 | `now()` | — | 继承 `BaseEntity`（UTC） |
| `updated_at` | `updatedAt` | `timestamptz` | 否 | `now()` | — | 继承 `BaseEntity`（UTC） |

部分唯一索引（通过迁移 SQL 创建，实体上用 `@Index(..., { unique: true, where: ... })` 声明保持一致）：
- `uq_data_dict_categories_global_name`：`(name) WHERE "family_id" IS NULL`
- `uq_data_dict_categories_family_name`：`(family_id, name) WHERE "family_id" IS NOT NULL`

关联字段：
- `family: Relation<FamilyEntity | null>`（`@ManyToOne(() => FamilyEntity, { nullable: true, onDelete: 'CASCADE' })` + `@JoinColumn({ name: 'family_id' })`）

#### B. 新增实体 `backend/src/database/entities/data-dict-item.entity.ts`（新增）
表名：`data_dict_items`（继承 `BaseEntity`）

| DB 列名 | TS 属性 | 类型 | 可空 | 默认值 | 约束 / 索引 | 说明 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `id` | `uuid` | 否 | `gen_random_uuid()` | PK | 继承 `BaseEntity` |
| `family_id` | `familyId` | `uuid` | 是 | `NULL` | FK → `families.id` (`ON DELETE CASCADE`)、`idx_data_dict_items_family_id` | 所属家庭 ID（冗余自所属分类，事务内强制与 `category.familyId` 一致） |
| `category_id` | `categoryId` | `uuid` | 否 | — | FK → `data_dict_categories.id` (`ON DELETE RESTRICT`)、`idx_data_dict_items_category_sort`、联合唯一 | 所属分类 ID |
| `title` | `title` | `varchar(200)` | 否 | — | `uq_data_dict_items_category_title` `(category_id, title)` | 字典项标题（`trim()`，同分类内唯一） |
| `value` | `value` | `text` | 否 | `''` | — | 参数值（纯文本，支持 `ILIKE` 模糊搜索） |
| `remark` | `remark` | `text` | 否 | `''` | — | 备注说明（纯文本，支持 `ILIKE` 模糊搜索） |
| `sort_order` | `sortOrder` | `integer` | 否 | `0` | 联合索引 `(category_id, sort_order, created_at)` | 排序权重（数值越小越靠前） |
| `is_enabled` | `isEnabled` | `boolean` | 否 | `true` | `idx_data_dict_items_is_enabled` | 是否启用：`true` 启用 / `false` 停用 |
| `created_by` | `createdBy` | `uuid` | 是 | `NULL` | FK → `users.id` (`ON DELETE SET NULL`)、`idx_data_dict_items_created_by` | 创建人用户 ID |
| `updated_by` | `updatedBy` | `uuid` | 是 | `NULL` | FK → `users.id` (`ON DELETE SET NULL`)、`idx_data_dict_items_updated_by` | 最后编辑人用户 ID |
| `created_at` | `createdAt` | `timestamptz` | 否 | `now()` | `idx_data_dict_items_created_at` | 继承 `BaseEntity`（UTC） |
| `updated_at` | `updatedAt` | `timestamptz` | 否 | `now()` | `idx_data_dict_items_updated_at` | 继承 `BaseEntity`（UTC） |

关联字段：
- `family: Relation<FamilyEntity | null>`（`ON DELETE CASCADE`）
- `category: Relation<DataDictCategoryEntity>`（`ON DELETE RESTRICT`）
- `creator: Relation<UserEntity | null>`（`ON DELETE SET NULL`）
- `updater: Relation<UserEntity | null>`（`ON DELETE SET NULL`）

#### C. 修改 `backend/src/database/entities/index.ts`
- 导入、命名导出并将 `DataDictCategoryEntity`、`DataDictItemEntity` 加入 `ALL_ENTITIES`。

#### D. 修改 `backend/src/rbac/rbac.constants.ts`
1. `MODULE_ACTION_DEFINITIONS` 新增：
   ```ts
   data_dict: [
     { code: 'create', label: '新增字典项' },
     { code: 'update', label: '编辑字典项' },
     { code: 'delete', label: '删除字典项' },
     { code: 'toggle_status', label: '启停字典项' },
   ],
   ```
2. `SEED_MENU_MODULES` 新增：
   ```ts
   {
     code: 'data_dict',
     name: '数据字典',
     description: '通用数据字典与分类维护',
     icon: 'BookOpen',
     gradient: 'from-cyan-500 to-blue-600',
     glow: 'shadow-cyan-500/35',
     sortOrder: 70,
     isSystem: true,
   },
   ```
3. 同步更新文件顶部注释（原写“仅保留当前已实现对应功能的 4 个内置模块” → 改为 5 个或通用描述）。

#### E. 新增迁移 `backend/src/database/migrations/1766340000000-AddDataDict.ts`
- `name = 'AddDataDict1766340000000'`。
- `up(queryRunner)`：
  1. `CREATE TABLE IF NOT EXISTS "data_dict_categories" (...)`（显式约束名 `pk_data_dict_categories`、`fk_data_dict_categories_family_id`）。
  2. 创建索引 `idx_data_dict_categories_family_id`、`uq_data_dict_categories_global_name`、`uq_data_dict_categories_family_name`。
  3. `CREATE TABLE IF NOT EXISTS "data_dict_items" (...)`（显式约束名 `pk_data_dict_items`、`uq_data_dict_items_category_title`、`fk_data_dict_items_family_id`、`fk_data_dict_items_category_id`、`fk_data_dict_items_created_by`、`fk_data_dict_items_updated_by`）。
  4. 创建索引 `idx_data_dict_items_family_id`、`idx_data_dict_items_category_sort`、`idx_data_dict_items_is_enabled`、`idx_data_dict_items_created_by`、`idx_data_dict_items_updated_by`、`idx_data_dict_items_created_at`、`idx_data_dict_items_updated_at`。
  5. 从 `SEED_MENU_MODULES` 过滤 `code === 'data_dict'`，参考 `1766310000000-AddUsersAndFamiliesMenuModules.ts` 执行 `INSERT INTO "menu_modules" ... ON CONFLICT ("code") DO UPDATE SET ...`。
- `down(queryRunner)`：按依赖倒序执行：
  1. `DELETE FROM "menu_modules" WHERE "code" = 'data_dict'`
  2. `DROP TABLE IF EXISTS "data_dict_items"`
  3. `DROP TABLE IF EXISTS "data_dict_categories"`

#### F. 修改 `backend/src/database/data-source.ts`
- 导入并注册 `AddDataDict1766340000000` 到 `migrations` 数组末尾。

---

### 5.2 后端业务模块 `backend/src/data-dict/`

全部新建文件：
1. `data-dict.types.ts`：定义响应类型（与前端 `types/management.ts` 一一对齐）
   - `DataDictScope = 'global' | 'family' | 'all'`
   - `DataDictUserBrief { id: string; displayName: string }`
   - `DataDictCategoryResponse { id: string; familyId: string | null; name: string; itemCount: number; enabledItemCount: number; createdAt: string; updatedAt: string }`
   - `DataDictItemResponse { id: string; familyId: string | null; categoryId: string; categoryName: string; title: string; value: string; remark: string; sortOrder: number; isEnabled: boolean; createdBy: string | null; creator: DataDictUserBrief | null; updatedBy: string | null; updater: DataDictUserBrief | null; createdAt: string; updatedAt: string }`
   - `DataDictItemListResponse { items: DataDictItemResponse[]; total: number; page: number | null; pageSize: number | null; totalPages: number | null; truncated: boolean }`
   - `DataDictFamilyOption { id: string; name: string; isActive: boolean }`
2. `data-dict.schemas.ts`：Zod 4 校验 Schema（注：query boolean 必须谨慎转换！**严禁直接 `z.coerce.boolean()`**，因为在 JS 中 `Boolean('false') === true`！必须用自定义 transform：`z.enum(['true', 'false']).transform((v) => v === 'true')` 或 `z.union([z.boolean(), z.enum(['true', 'false'])]).transform(...)`）：
   - `UNPAGINATED_MAX_LIMIT = 1000`
   - `listCategoriesQuerySchema`：`familyId?: uuid`、`scope?: 'global' | 'family' | 'all'`（默认 `'all'`）、`keyword?: string`、`onlyEnabled?: queryBoolean`（默认 `false`）。
   - `listItemsQuerySchema`：
     - `paginated?: queryBoolean`（默认 `true`）
     - `page?: coerce int min(1)`（默认 `1`）
     - `pageSize?: coerce int min(1) max(100)`（默认 `20`）
     - `familyId?: uuid`
     - `scope?: 'global' | 'family' | 'all'`（默认 `'all'`）
     - `categoryId?: uuid`
     - `categoryName?: string`（`trim()`）
     - `isEnabled?: queryBoolean`
     - `title?: string`、`value?: string`、`remark?: string`
     - `createdBy?: uuid`、`updatedBy?: uuid`
     - `createdFrom?: isoDatetime`、`createdTo?: isoDatetime`（`.refine` 校验 `createdFrom <= createdTo`）
     - `updatedFrom?: isoDatetime`、`updatedTo?: isoDatetime`（`.refine` 校验 `updatedFrom <= updatedTo`）
     - `sortBy?: 'sortOrder' | 'createdAt' | 'updatedAt' | 'title'`（默认 `'sortOrder'`）
     - `sortOrder?: 'asc' | 'desc'`（默认 `'asc'`）
     - 若 `scope === 'global'` 且同时传了 `familyId` → 返回 `400 BadRequest`（参数冲突校验）。
   - `createItemSchema`：
     - `familyId: z.uuid().nullable().optional()`（默认 `null`）
     - `categoryName: z.string().trim().min(1).max(100)`
     - `title: z.string().trim().min(1).max(200)`
     - `value: z.string().max(50000).default('')`（防超大文本拖库）
     - `remark: z.string().max(10000).default('')`
     - `sortOrder: z.number().int().min(-999999).max(999999).default(0)`
     - `isEnabled: z.boolean().default(true)`
   - `updateItemSchema`：`categoryName` / `title` / `value` / `remark` / `sortOrder` / `isEnabled` 均可选，且 `.refine((v) => Object.keys(v).length > 0, '至少提供一个待修改字段')`；**不含 `familyId`**。
   - `updateItemStatusSchema`：`{ isEnabled: z.boolean() }`。
   - `listFamiliesQuerySchema`：`{ keyword?: string }`。
3. `data-dict.service.ts`：纯领域服务（**不注入/不依赖 `UserPolicy`，不做超管校验**，供其他业务模块直接复用）：
   - 常量/工具：`escapeLikePattern(raw: string): string`（转义 `\`、`%`、`_` 并配合 `ESCAPE '\\'`）；`toUserBrief(user)`（`user.nickname || user.username` 映射为 `displayName`，与现有用户展示习惯保持一致；实施前核对 `UserEntity` 字段名确认是 `nickname` / `username`）。
   - `listFamilyOptions(keyword?)`：查 `families` 返回 `{ id, name, isActive }`（按 `isActive DESC, name ASC`）。
   - `listCategories(query)`：从 `data_dict_categories` `LEFT JOIN data_dict_items` 聚合 `COUNT(item.id)` 与 `COUNT(item.id) FILTER (WHERE item.is_enabled = true)`；当 `onlyEnabled = true` 时加 `HAVING COUNT(item.id) FILTER (WHERE item.is_enabled = true) > 0`。
   - `listItems(query)`：
     - 构造 `QueryBuilder` 联查 `category`、`creator`、`updater`（仅 select 所需列：`id`, `username`, `nickname`，严禁带出密码哈希等敏感列！）。
     - 精确条件：`scope`（`global` → `item.family_id IS NULL`；`family` → `item.family_id IS NOT NULL`）、`familyId`、`categoryId`、`categoryName`、`isEnabled`、`createdBy`、`updatedBy`、`createdFrom`/`createdTo`、`updatedFrom`/`updatedTo`。
     - 模糊条件：`ILIKE :kw ESCAPE '\\'`（分别作用于 `title`、`value`、`remark`）。
     - 排序：`sortBy === 'sortOrder'` 时按 `item.sort_order <dir>, item.created_at DESC, item.id ASC`（稳定兜底防分页漂移）。
     - 分页：
       - `paginated === true`：`skip((page - 1) * pageSize).take(pageSize)` + `getManyAndCount()`，计算 `totalPages = total === 0 ? 0 : Math.ceil(total / pageSize)`，`truncated = false`。
       - `paginated === false`：`take(UNPAGINATED_MAX_LIMIT)` + `getManyAndCount()`，`page = null, pageSize = null, totalPages = null, truncated = total > UNPAGINATED_MAX_LIMIT`。
   - `getItemById(id)`：不存在抛 `NotFoundException('字典项不存在')`。
   - `createItem(actorId, input)`：事务内执行：
     1. 若 `input.familyId` 非空，查 `families` 确认存在（否则 `NotFoundException('所属家庭不存在')`）。
     2. 原子建/查分类（`INSERT ... ON CONFLICT DO NOTHING` + `SELECT`；`familyId === null` 用 `family_id IS NULL`）。
     3. 插入 `data_dict_items`（`createdBy = actorId`、`updatedBy = actorId`、`familyId = category.familyId`）。
     4. 捕获 `isUniqueViolation(err)` → 抛 `ConflictException('当前分类下已存在同名标题')`。
   - `updateItem(actorId, id, input)`：事务内执行：
     1. `pessimistic_write` 锁目标行，不存在抛 `NotFoundException`。
     2. 若传了 `categoryName` 且与原分类名不同：同作用域原子建/查新分类，先更新 `item.categoryId = newCategoryId`，再原子删旧分类（`DELETE FROM data_dict_categories WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM data_dict_items WHERE category_id = $1)`）。
     3. 刷新 `updatedBy = actorId` 与传入字段。
     4. 捕获 `isUniqueViolation(err)` → 抛 `ConflictException('目标分类下已存在同名标题')`。
   - `updateItemStatus(actorId, id, isEnabled)`：直接更新 `is_enabled` 与 `updated_by = actorId`，不存在抛 `NotFoundException`。
   - `deleteItem(id)`：事务内执行：
     1. `pessimistic_write` 锁目标行取 `categoryId`，不存在抛 `NotFoundException`。
     2. 删除 `data_dict_items`。
     3. 执行 `DELETE FROM data_dict_categories WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM data_dict_items WHERE category_id = $1)`。
   - **重要并发细节**：若「删除最后一条」与「同分类新增」并发执行，PostgreSQL 中 `DELETE ... WHERE NOT EXISTS (...)` 与 `INSERT INTO data_dict_items` 在 `READ COMMITTED` 下仍可能出现极小窗口：`DELETE` 读到空快照后准备删分类，而并发 `INSERT` 刚好引用该分类。解决方法：**在删除/移出旧分类前，先对分类行加 `SELECT id FROM data_dict_categories WHERE id = $1 FOR UPDATE`；在新增/换入新分类拿到 `categoryId` 后同样对该分类行 `SELECT id FROM data_dict_categories WHERE id = $1 FOR UPDATE`**（或在 `upsert` 后的 `SELECT` 直接带 `FOR UPDATE`），这样同一分类的增删改完全串行化，彻底消除 FK 竞态！
     - **死锁防范**：`updateItem` 切换分类时涉及新旧两个分类行，统一按 `categoryId` 字符串字典序升序加 `FOR UPDATE` 锁，避免 A→B 与 B→A 并发死锁。
4. `data-dict.controller.ts`：
   - `@ApiTags('data-dict')`、`@ApiBearerAuth()`、`@Controller({ path: 'data-dict', version: '1' })`
   - **全部端点统一标注 `@Can(UserPolicy, 'manage')`**：
     - `GET families` → `{ items: DataDictFamilyOption[] }`
     - `GET categories` → `{ items: DataDictCategoryResponse[] }`
     - `GET items` → `DataDictItemListResponse`
     - `GET items/:id` → `DataDictItemResponse`
     - `POST items` → `201` `DataDictItemResponse`
     - `PATCH items/:id` → `200` `DataDictItemResponse`
     - `PATCH items/:id/status` → `200` `DataDictItemResponse`
     - `DELETE items/:id` → `204 No Content`
   - 注意静态路由（`families`、`categories`、`items`）与参数路由（`items/:id`）无冲突。
5. `data-dict.module.ts`：
   - `imports: [TypeOrmModule.forFeature([DataDictCategoryEntity, DataDictItemEntity, FamilyEntity, UserEntity]), UsersModule]`（导入 `UsersModule` 以使用 `UserPolicy`）。
   - `controllers: [DataDictController]`
   - `providers: [DataDictService]`
   - `exports: [DataDictService]`（供后续业务模块注入复用）。
6. 修改 `backend/src/app.module.ts`：在 `imports` 末尾追加 `DataDictModule`。
7. 新增单测 `backend/src/data-dict/data-dict.service.spec.ts`：使用 Vitest `vi.fn()` 覆盖核心事务与边界逻辑（详见第 9 节）。

---

### 5.3 前端代码改动

#### A. 修改 `frontend/src/constants/systemModules.ts`
1. 从 `lucide-react` 导入 `BookOpen`。
2. 在 `MODULE_ICON_MAP` 中添加 `BookOpen`。
3. 在 `IMPLEMENTED_MODULE_IDS` 中添加 `'data_dict'`。
4. 在 `SYSTEM_MODULES` 中添加兜底条目：
   ```ts
   {
     id: 'data_dict',
     name: '数据字典',
     description: '通用数据字典与分类维护',
     icon: BookOpen,
     gradient: 'from-cyan-500 to-blue-600',
     glow: 'shadow-cyan-500/35',
   },
   ```
5. （可选）暂不配置 PNG，自动回退为 Lucide `BookOpen` + `from-cyan-500 to-blue-600` 卡片图标，无需新增二进制图片资源。

#### B. 修改 `frontend/src/components/menu/SystemMenuPanel.tsx`
- 导入 `DataDictPanel`。
- 在 `isEmbeddedModuleOpen` 三元分支（lines 295-303）新增：
  ```tsx
  activeModuleId === 'data_dict' ? (
    <DataDictPanel timeMode={timeMode} />
  ) : ...
  ```

#### C. 修改 `frontend/src/types/management.ts`
- 新增与后端 `data-dict.types.ts` 一一对应的类型（所有字段带中文 JSDoc 注释）：
  - `DataDictScope`
  - `DataDictUserBrief`
  - `DataDictCategoryDTO`
  - `DataDictItemDTO`
  - `DataDictItemListResponse`
  - `DataDictFamilyOption`
  - `ListDataDictCategoriesQuery`
  - `ListDataDictItemsQuery`
  - `CreateDataDictItemPayload`
  - `UpdateDataDictItemPayload`

#### D. 新增 `frontend/src/api/dataDict.ts`
复用 `apiRequest`（`@/api/client`）与手写 `URLSearchParams()`，封装：
- `fetchDataDictFamilies(keyword?: string)` → `GET /api/v1/data-dict/families`
- `fetchDataDictCategories(query?: ListDataDictCategoriesQuery)` → `GET /api/v1/data-dict/categories`
- `fetchDataDictItems(query?: ListDataDictItemsQuery)` → `GET /api/v1/data-dict/items`
- `fetchDataDictItem(id: string)` → `GET /api/v1/data-dict/items/:id`
- `createDataDictItem(payload: CreateDataDictItemPayload)` → `POST /api/v1/data-dict/items`
- `updateDataDictItem(id: string, payload: UpdateDataDictItemPayload)` → `PATCH /api/v1/data-dict/items/:id`
- `updateDataDictItemStatus(id: string, isEnabled: boolean)` → `PATCH /api/v1/data-dict/items/:id/status`
- `deleteDataDictItem(id: string)` → `DELETE /api/v1/data-dict/items/:id`

> 注意：`paginated`、`isEnabled`、`onlyEnabled` 序列化为 `'true'` / `'false'` 字符串（仅在 `!== undefined` 时写入）。

#### E. 新增前端组件目录 `frontend/src/components/dataDict/`（拆分为 4 个 ≤ 500 行文件）
1. `dataDictHelpers.ts`：
   - 作用域显示标签与颜色（全局 / 家庭私有）。
   - 时间格式转换工具 `formatDateTime(iso)`（复用现有 `UsersManagementPanel` 格式风格，不依赖 `dayjs`）。
   - 空筛选草稿初始值 `DEFAULT_FILTER_DRAFT`。
   - 草稿 → 查询参数规范化函数（如 `scope === 'global'` 时清除 `familyId`；`datetime-local` 或 `RangePicker` 值转为 ISO 8601 UTC 字符串；起止时间顺序校验）。
2. `DataDictFilterBar.tsx`：
   - 筛选字段完整覆盖需求：
     - 作用域（`全部 / 全局 / 家庭私有`）
     - 所属家庭（`<Select showSearch optionFilterProp="label" allowClear />`，作用域为 `global` 时禁用并清空）
     - 分类（`<Select showSearch optionFilterProp="label" allowClear />`，按作用域联动刷新）
     - 启用状态（`全部 / 启用 / 停用`）
     - 标题关键字（模糊）
     - 参数值关键字（模糊）
     - 备注关键字（模糊）
     - 创建人（`<Select showSearch optionFilterProp="label" allowClear filterOption={false} onSearch={...} />`，复用 `fetchUsers` 远程搜索）
     - 最后编辑人（同上，复用 `fetchUsers` 远程搜索）
     - 创建时间范围（Antd `DatePicker.RangePicker` `showTime`，**禁止直接 `import dayjs from 'dayjs'`**，仅在 `onChange` 回调中读取 `values?.[0]?.toISOString()` / `values?.[1]?.toISOString()`；若 TS 对传递类型报严格错误，则回退为一对受控 `<Input type="datetime-local" />`）
     - 更新时间范围（同上）
   - 按钮：查询（支持回车触发）、重置、分页模式切换（`分页` / `不分页` Switch）。
3. `DataDictItemModal.tsx`：
   - 使用 `<Modal destroyOnHidden>`，同时支持新建与编辑模式。
   - 表单字段：
     - 作用域选择（新建可选「系统全局」或指定家庭；编辑模式置灰展示且禁止修改 `familyId`）。
     - 所属分类：**使用可搜索、可自由输入的分类控件**（推荐 Antd `<AutoComplete>` 或带自定义输入提示的 ComboBox，选项来源于当前作用域下已有分类名——用户既可直接选择已有分类，也可输入新分类名自动创建！若使用 `<Select mode="tags" maxCount={1} showSearch optionFilterProp="label" />` 需严格遵守 `AGENTS.md`）。
     - 标题（必填，`1 ~ 200` 字符）。
     - 参数值（`Input.TextArea`，纯文本，允许为空）。
     - 备注（`Input.TextArea`，纯文本，允许为空）。
     - 排序号（`InputNumber`，整数，默认 `0`）。
     - 启用状态（`<Switch checkedChildren="启用" unCheckedChildren="停用" />`，新建默认 `true`）。
   - 后端返回 `409`（同分类重名）时直接在弹窗内展示清晰中文错误且保留用户已填内容。
4. `DataDictPanel.tsx`：
   - 接收 `timeMode: TimeMode`，沿用昼夜磨砂卡片风格。
   - 使用 `useAuthStore((s) => s.hasPermission)` 控制「新建 / 编辑 / 启停 / 删除」按钮显隐（超管默认全部为 `true`，普通角色沿用通用 RBAC 配置逻辑）。
   - 捕获 `ApiError` 且 `statusCode === 403` 时渲染 `<Result>` 友好提示（「当前通用数据字典管理接口仅允许超级管理员访问」），与 `UsersManagementPanel` 完全一致。
   - 列表请求使用递增 `reqIdRef` 防竞态；切换筛选/分页/增删改完成后同步刷新分类下拉列表（因为新增/改分类/删除会自动增减分类！）。
   - `truncated === true` 时在表格上方展示 Antd `<Alert type="warning" showIcon message="当前不分页模式仅展示前 1000 条记录，请缩小筛选范围或切换为分页查看。" />`。
   - 表格列：分类（含全局/家庭徽标）、标题、参数值（超长省略 + Tooltip）、备注（超长省略 + Tooltip）、排序、状态（Tag）、创建人、最后编辑人、创建时间、更新时间、操作（编辑、启用/停用 Popconfirm、删除 Popconfirm）。
   - 分页模式：`pagination={{ current, pageSize, total, showSizeChanger: true, pageSizeOptions: [10, 20, 50, 100], showTotal }}`；不分页模式：`pagination={false}`。

---

## 6. 边界条件、异常处理与防新 Bug 设计

| 检查维度 | 风险场景 | 防护落点 |
| :--- | :--- | :--- |
| **调用方全覆盖** | `SEED_MENU_MODULES` 被旧迁移 `1766300000000` 遍历；`ALL_ENTITIES` 被两处消费；`SystemMenuPanel` 默认 `else` 渲染权限面板 | 新迁移使用 `ON CONFLICT ("code") DO UPDATE` 幂等覆盖；`index.ts` 同步导出新实体；`SystemMenuPanel` 显式加 `activeModuleId === 'data_dict'` 分支 |
| **并发与竞态（后端）** | 并发同分类名新建撞唯一约束；A 删最后一条空分类的同时 B 往该分类插入新数据；A→B 与 B→A 同时改分类死锁 | `INSERT ... ON CONFLICT DO NOTHING` + `SELECT ... FOR UPDATE` 锁定分类行；切换新旧分类按 `categoryId` 字典序加锁；`DELETE ... WHERE NOT EXISTS (...)` 原子清理 |
| **并发与竞态（前端）** | 快速切换筛选/分页导致旧响应覆盖新结果；删除最后一条后分类下拉残留幽灵分类；分页删除最后一条导致空页 | 列表请求用 `reqIdRef` 丢弃过期响应；增/改/删成功后重新拉取分类列表；删除后若当前页 `> 1` 且本页只剩 1 条，自动退回 `page - 1` 再查询 |
| **边界与异常输入** | `Boolean('false') === true`；模糊搜索含 `%`、`_`、`\`；`scope=global` 又传 `familyId`；`from > to`；标题/分类首尾空格；超长文本；不分页全表拉爆 | Zod 用 `z.enum(['true', 'false'])` 显式转 boolean；`escapeLikePattern` + `ESCAPE '\\'`；refine 校验参数冲突与时间区间；统一 `trim()`；限制 `value/remark` 长度；不分页硬上限 `1000` 并返回 `truncated` |
| **权限与安全** | 非超管通过直接调用 API 或勾选通用 RBAC 菜单绕过权限；联查用户带出 `passwordHash`；越权跨家庭移动字典项 | 全部 `/api/v1/data-dict/*` 端点强制 `@Can(UserPolicy, 'manage')`；`SELECT` 显式限定 `creator/updater` 字段；`updateItemSchema` 排除 `familyId` |
| **老数据与向后兼容** | 存量库已跑过 `1766300000000`；软停用家庭（`is_active=false`）在字典中仍有记录 | 存量库靠新迁移幂等插入 `menu_modules` 与建表；家庭下拉接口返回 `isActive` 字段并在界面标注「已停用」 |
| **生命周期与资源** | 弹窗关闭后残留上次表单值/校验错误；卸载后异步回调 `setState`；`dayjs` 未声明依赖导致构建失败 | `<Modal destroyOnHidden>`；请求通过 `reqIdRef` / cancelled 标志保护；禁止直接 `import dayjs` |
| **存量路径防回归** | `families.deleteFamily` 行为、RBAC 权限聚合与勾选 UI、其他 4 个菜单面板与 Dock | 不改动任何既有业务模块源码；`data_dict` 按完全一致的范式接入 |

---

## 7. 实施注意事项与约束红线

> **新对话接手执行前必读：所有约束与隐性坑点已集中落盘于此。**

### 7.1 禁止触碰与范围红线
- **严禁修改** `backend/src/rbac/rbac.service.ts`、现有 `frontend/src/components/rbac/*`、现有 `users` / `families` / `auth` 的业务逻辑与权限校验规则。
- **严禁**为 `data_dict` 引入新的 RBAC 特判或新的 Policy 类；后端统一复用 `@Can(UserPolicy, 'manage')`（从 `UsersModule` 导入）。
- **严禁**在 `DataDictService` 内部硬编码超管校验（保持纯数据/事务服务以便未来业务模块复用）。
- **严禁**在前端引入 `axios`、`react-router`、`@tanstack/react-query`、`dayjs` 等新 npm 依赖；**严禁**执行 `rm -rf`、破坏性 git 命令或删除 `docs/time.json` 历史记录。
- **必须遵守**仓库 `AGENTS.md`：
  1. 任务开始与结束调用 `python .agents/skills/task-time-tracker/scripts/record_time.py start/finish` 记录工时。
  2. 所有新增/修改的 TypeORM 实体类及**每一个字段**必须写清晰的**简体中文 JSDoc 注释**。
  3. 所有代码、迁移、配置文件说明性注释优先使用**简体中文**。
  4. 前端所有可搜索 `<Select>` 必须显式设置 `optionFilterProp="label"`（或对自定义 ReactNode 传 `filterOption`）。

### 7.2 环境、配置与前置依赖
- **Backend**：纯 ESM（`"type": "module"`），**所有相对导入必须带 `.js` 后缀**；测试使用 Vitest（`vi.fn()`，非 `jest.fn()`）；无 `__dirname`（用 `import.meta.dirname`）。
- **Backend 数据库迁移**：必须先 `npm run build` 生成 `dist/`，再执行 `npm run db:migrate`。
- **Backend 迁移不一致提醒**：`database.module.ts` 目前未注册 `1766310000000` ~ `1766330000000`；若当前环境依赖 `DB_MIGRATIONS_RUN=true` 启动自动迁移，请在动手前与用户确认是否顺带补齐 `database.module.ts`（默认仅更新 `data-source.ts` 保持最小侵入）。
- **Frontend**：使用 **Rsbuild**（非 Vite），`npm run build` 会清空并写入仓库根目录 `../web`。没有 `lint` 和 `test` 脚本，以 `npm run typecheck` 和 `npm run build` 作为前端静态验收门槛。
- **Frontend 单文件约束**：沿用项目 `docs/qdev/2026-12-22-people-family-management.md` 约定，合理拆分组件，保持单文件 ≤ 500 行。

### 7.3 实施前的 2 个微核对点（读一下代码确认精确字段名即可）
1. 读取 `backend/src/database/entities/user.entity.ts`，确认用户展示名称字段是 `nickname` / `username`（避免字段名拼写错误），用于 `toUserBrief()`。
2. 读取 `frontend/src/components/users/UsersManagementPanel.tsx`（确认 `formatDateTime` 样式与 403 `<Result>` 写法）与 `frontend/src/components/dataDict/DataDictFilterBar.tsx` 选型（验证 `DatePicker.RangePicker` 不显式导入 `dayjs` 是否能通过 `tsc --noEmit` 与 `rsbuild build`；若类型或运行时有问题，立即换用受控 `<Input type="datetime-local" />`）。

### 7.4 本轮沟通已确认的口径（避免遗忘）
- 后端通用 `/api/v1/data-dict/*` **只允许超管**（`users.role === 'admin'`），但前端/RBAC 菜单与权限勾选**保持完全通用配置逻辑**，不对此做特殊隐藏或提示改造（仅在非超管点进去调用 API 返回 `403` 时显示友好无权限提示）。
- 后续复用数据字典表的业务模块将**各自单独设计接口**（强制要求 `familyId`、校验家庭成员与业务 Schema），直接注入 `DataDictService` 调用，而非走 HTTP 调 `/api/v1/data-dict/*`。
- 编辑字典项时 `familyId` 不可变更；`data_dict_items.value` 为纯文本 `text`；同分类 `title` 严格唯一；分类表只读无增删改接口。

---

## 8. 分步实施计划

| 步骤 | 内容 | 前置依赖 | 本步自检标准 |
| :--- | :--- | :--- | :--- |
| **Step 1** | 核对 `user.entity.ts` 展示名字段；新增 `data-dict-category.entity.ts`、`data-dict-item.entity.ts` 并注册到 `entities/index.ts` | 无 | 所有字段均有简体中文 JSDoc；ESM `.js` 后缀正确 |
| **Step 2** | 更新 `rbac.constants.ts`（`MODULE_ACTION_DEFINITIONS` 与 `SEED_MENU_MODULES` 新增 `data_dict`）；新增迁移 `1766340000000-AddDataDict.ts` 并注册到 `data-source.ts` | Step 1 | `npm run build` 通过；迁移支持幂等 `up` 与完整 `down` |
| **Step 3** | 实现 `backend/src/data-dict/`（`types` / `schemas` / `service` / `controller` / `module`），并在 `app.module.ts` 注册 `DataDictModule` | Step 2 | `npm run build` 与 `npm run lint` 零报错 |
| **Step 4** | 编写 `backend/src/data-dict/data-dict.service.spec.ts` 覆盖关键事务、防重名、并发锁序、分页/截断、参数校验 | Step 3 | `npm test` 全部通过 |
| **Step 5** | 前端接线与实现：`systemModules.ts`、`SystemMenuPanel.tsx`、`types/management.ts`、`api/dataDict.ts` | Step 3 契约 | `npm run typecheck` 通过 |
| **Step 6** | 前端实现 `frontend/src/components/dataDict/`（`dataDictHelpers.ts`、`DataDictFilterBar.tsx`、`DataDictItemModal.tsx`、`DataDictPanel.tsx`） | Step 5 | `npm run typecheck` 与 `npm run build` 均通过，单文件 ≤ 500 行 |
| **Step 7** | 端到端联调与回滚校验（如具备本地 DB）：执行迁移 `db:migrate`、用超管/普通账号验证各接口与界面交互 | Step 4, Step 6 | 通过第 9 节验收清单 |

---

## 9. 测试与验收方案

### 9.1 后端单元测试用例（`data-dict.service.spec.ts`）
1. **新增（自动建分类）**：全局（`familyId: null`）与家庭私有（`familyId: uuid`）各自调用 `INSERT ... ON CONFLICT DO NOTHING` 并正确写入 `familyId`/`createdBy`/`updatedBy`。
2. **新增（同分类重名）**：捕获 PG `23505` 错误并抛出 `409 ConflictException`。
3. **新增（家庭不存在）**：`familyId` 查不到记录时抛出 `404 NotFoundException`。
4. **修改（不改分类）**：只更新指定字段与 `updatedBy`，不触发分类创建或删除。
5. **修改（切换分类）**：新旧分类按 `categoryId` 字典序升序加 `FOR UPDATE` 锁；更新后原子执行 `DELETE ... WHERE NOT EXISTS (...)` 清理旧分类。
6. **启停切换**：`updateItemStatus` 仅改 `isEnabled` 与 `updatedBy`，不删分类。
7. **删除（自动回收空分类）**：删除字典项后执行 `DELETE ... WHERE NOT EXISTS (...)`；记录不存在抛出 `404`。
8. **查询（模糊转义）**：关键词含 `%`、`_`、`\` 时被正确转义。
9. **查询（分页 vs 不分页）**：`paginated=true` 正确计算 `totalPages` 且 `truncated=false`；`paginated=false` 超过 `1000` 条时返回前 `1000` 条且 `truncated=true`。
10. **Schema 校验**：`isEnabled='false'` 正确解析为 `false`（非 `true`）；`scope='global'` + `familyId` 报错；`createdFrom > createdTo` 报错；空 `PATCH` body 报错；`PATCH` 忽略或拒绝 `familyId`。
11. **权限验证**：验证控制器所有方法均标注 `@Can(UserPolicy, 'manage')`（非超管返回 `403`）。

### 9.2 前端与联调手工验收清单
1. **菜单与 RBAC 通用配置**：超管菜单面板可见「数据字典」（`BookOpen` 图标），点击打开面板并记录最近访问 Dock；角色/权限管理界面可见 `data_dict` 及 4 个细粒度动作并可正常勾选保存。
2. **超管门禁**：普通账号勾选 `data_dict` 后点击进入，调用接口返回 `403` 并展示友好无权限提示（不崩溃、不白屏）。
3. **筛选全覆盖**：依次验证作用域（全部/全局/家庭私有）、所属家庭（含未加入家庭与已停用家庭标记）、分类、状态、模糊标题/参数值/备注、创建人、最后编辑人、创建时间范围、更新时间范围，以及回车查询与重置。
4. **分页与不分页**：验证页码切换、`pageSize` 切换，以及切换「不分页」后 `truncated` 告警展示。
5. **分类联动闭环**：
   - 新增一条新分类数据 → 分类下拉立即出现该分类；
   - 同分类新建同名标题 → 弹窗报错且不丢失已填内容；
   - 停用该分类下最后一条数据 → 分类仍在（管理端筛选可见）；
   - 将最后一条数据编辑切换到新分类 → 旧分类自动消失、新分类自动出现；
   - 删除该分类下最后一条数据 → 分类自动消失；若当前页删空且 `page > 1`，自动回退上一页。
6. **搜索规范自检**：所有可搜索 `<Select>` 输入中文名称均可命中对应选项。
7. **昼夜主题**：切换日间/夜间模式，工具栏、筛选栏、表格、弹窗、Tag 对比度正常无错位。

### 9.3 自动化校验命令
```powershell
# 后端
cd e:\qbb\github\the_milky_way\backend
npm run lint
npm run build
npm test

# 前端
cd e:\qbb\github\the_milky_way\frontend
npm run typecheck
npm run build
```

---

## 10. 风险评估与回滚方案

| 风险 | 影响 | 缓解措施 |
| :--- | :--- | :--- |
| `database.module.ts` 迁移列表与 `data-source.ts` 不一致 | 若生产环境启用 `DB_MIGRATIONS_RUN=true` 而未跑 CLI `db:migrate`，新表不会自动建 | 发布说明明确执行 `npm run build && npm run db:migrate`（或按需补齐 `database.module.ts`） |
| `DatePicker.RangePicker` 与未直接声明的 `dayjs` 冲突 | `tsc --noEmit` 或 `rsbuild build` 报错 | 不直接 `import dayjs`；若仍有类型报错则切换为原生 `datetime-local` |
| 运维 SQL 物理删除 `families` 行 | 因 `data_dict_items.category_id` 为 `ON DELETE RESTRICT`，可能触发外键冲突 | 迁移/实体注释明确先删 `data_dict_items` 再删 `families`；业务侧 `deleteFamily` 为软停用不受影响 |
| 全量 `paginated=false` 数据膨胀 | 单次查询响应过大 | 后端硬上限 `1000` 条并返回 `truncated: true`，前端提示缩小范围 |

### 回滚步骤
1. **数据库回滚**（如已执行迁移）：
   ```powershell
   cd e:\qbb\github\the_milky_way\backend
   npm run db:revert
   ```
   将自动删除 `menu_modules` 中 `data_dict` 记录、`data_dict_items` 表及 `data_dict_categories` 表。
2. **代码回滚**：回退本次新增的 `data-dict` 前后端目录与实体/迁移文件，以及对 `entities/index.ts`、`rbac.constants.ts`、`data-source.ts`、`app.module.ts`、`systemModules.ts`、`SystemMenuPanel.tsx`、`types/management.ts` 的增量修改；前端重新执行 `npm run build` 更新 `../web`。
