# 人员管理与家庭管理模块实施方案

> 创建日期：2026-12-22
> 分支：`feat/people-family-management`
> Worktree：`E:\qbb\github\the_milky_way-people-family-management`

## 1. 背景与目标

当前系统后端已完整实现人员管理（`/api/v1/users`）与家庭管理（`/api/v1/families`）相关接口，但前端仅内置了「角色管理（`roles`）」与「权限管理（`permissions`）」两个工作区模块。

本次任务目标：
1. 在后端菜单种子与数据库迁移中新增「人员管理（`users`）」与「家庭管理（`families`）」两个系统菜单模块；
2. 在前端完整实现人员管理与家庭管理工作区，接入既有 `SystemMenuPanel` 菜单体系、昼夜磨砂主题与底部最近访问拓展坞；
3. 严格贯彻组件化拆分与单文件 ≤ 500 行约束，复用既有 `apiRequest`、`formatApiErrorMessage`、`useAuthStore`、Ant Design 6 与 Lucide 图标体系。

## 2. 功能点明细（逐条可验收）

### 2.1 后端菜单模块补齐
- [ ] `SEED_MENU_MODULES` 新增 `users`（人员管理）与 `families`（家庭管理）两条系统内置菜单配置。
- [ ] 新增幂等 TypeORM 迁移 `1766310000000-AddUsersAndFamiliesMenuModules.ts`，向 `menu_modules` 插入或更新 `users`、`families` 两条记录；回滚时删除这两条记录（及对应关联权限/最近访问记录如有必要）。

### 2.2 前端人员管理模块（`users`）
- [ ] 工具栏：展示模块标题、当前查询总数、刷新按钮；若具备创建权限则显示「新建人员」按钮。
- [ ] 筛选区：支持按关键字（用户名/昵称/邮箱）、角色（全部/超级管理员/普通用户）、状态（全部/启用/禁用）筛选，并支持清空重置。
- [ ] 人员列表表格：展示用户名、昵称/头像、联系方式（邮箱/手机号）、账号性质标签（超级管理员锁定提示 / 普通用户）、状态标签（启用/禁用）、最近登录时间、创建时间、操作列。
- [ ] 游标分页：支持基于后端 `nextCursor` 的「加载更多」分页机制（或重置第一页）。
- [ ] 新建人员弹窗：用户名、初始密码（≥8 位）、昵称（可选）、邮箱（可选）、手机号（可选）、状态（启用/禁用）。角色固定为普通用户（前端明确提示超管仅支持 SQL 创建）。
- [ ] 编辑人员弹窗：昵称、邮箱、手机号、状态（启用/禁用）。对超级管理员账号禁用状态切换；对当前登录管理员自身禁用状态切换（防自锁）。
- [ ] 快捷启停操作：普通用户（且非自身）支持二次确认后快速启用/禁用账号。
- [ ] 重置密码弹窗：支持管理员为任意指定账号重置新密码（≥8 位 + 确认密码），重置后提示该账号已有会话将被吊销。
- [ ] 权限与空态提示：非超级管理员若调用 `/api/v1/users` 返回 403，展示清晰的友好无权限提示（因为后端 `UserPolicy.manage` 限制仅 `users.role === 'admin'` 可管理全量账号）。

### 2.3 前端家庭管理模块（`families`）
- [ ] 顶部工具栏：展示标题、刷新按钮、「邀请码加入」按钮、「创建家庭」按钮。
- [ ] 左右分栏工作区（响应式，窄屏上下堆叠）：
  - 左侧家庭列表：展示当前用户所属全部家庭卡片（名称、头像首字、成员数、我的角色标签 Owner/Admin/Member、我的别名），支持选中切换，空态引导创建或加入。
  - 右侧家庭详情工作区：选中家庭后展示家庭概览头（名称、描述、成员数、我的角色、编辑/删除按钮）及三个页签：
    1. **成员管理**：成员列表（用户名、昵称、家庭角色标签、家庭别名、加入时间、最近访问）；Owner/Admin 可「添加成员」（按用户名或用户 UUID）、修改成员别名与角色、移除成员；Owner 可「转让房主」给其他成员。
    2. **邀请码管理**：Owner/Admin 查看邀请码列表（邀请码、授权角色、使用次数/上限、过期时间、状态标签：有效/已撤销/已过期）、创建邀请码（角色 member/admin、最大使用次数可选、有效小时数）、一键复制邀请码、撤销邀请码。
    3. **家庭设置**：展示家庭键值设置列表（key、JSON/文本值、更新时间）；成员可新增/编辑设置（支持 JSON 校验）；Owner/Admin 可删除设置。
- [ ] 创建家庭弹窗：家庭名称（必填）、头像 URL（可选）、描述（可选）。创建后自动刷新列表并选中新家庭，同时同步 `useAuthStore.families`。
- [ ] 编辑家庭弹窗：家庭名称、头像 URL、描述。
- [ ] 邀请码加入弹窗：输入邀请码（自动大写去空格）、可选家庭别名。成功后刷新家庭列表并选中加入的家庭，同步 `useAuthStore.families`。
- [ ] 删除家庭确认：仅房主可见，二次确认后删除并刷新列表与 `useAuthStore.families`。
- [ ] 切换选中家庭时，静默调用 `POST /api/v1/families/:familyId/touch` 更新最近访问时间（失败不阻断展示）。

### 2.4 系统菜单与状态集成
- [ ] `IMPLEMENTED_MODULE_IDS` 新增 `'users'` 与 `'families'`，`SYSTEM_MODULES` 兜底列表同步新增对应配置。
- [ ] `SystemMenuPanel` 正确映射 `users` -> `UsersManagementPanel`、`families` -> `FamilyManagementPanel`。
- [ ] `useAuthStore` 新增 `setFamilies(families: FamilySummary[])` 与 `refreshFamilies()` 动作，供家庭管理增删改后同步顶部家庭标签。
- [ ] `MODULE_ICON_MAP` 新增 `Home` 图标（供家庭管理菜单图标动态解析）。

## 3. 组件拆分方案

### 3.1 可复用资产映射
| 资产路径 | 复用方式 | 说明 |
|---|---|---|
| `frontend/src/api/client.ts` | 直接复用 | 复用 `apiRequest`、`ApiError`、`formatApiErrorMessage` |
| `frontend/src/stores/useAuthStore.ts` | 改造复用 | 增加 `setFamilies` / `refreshFamilies` 方法 |
| `frontend/src/constants/systemModules.ts` | 改造复用 | 新增 `Home` 图标映射、`users` 与 `families` 已实现模块 ID 与兜底项 |
| `frontend/src/components/menu/SystemMenuPanel.tsx` | 改造复用 | 挂载 `UsersManagementPanel` 与 `FamilyManagementPanel` |
| `frontend/src/types.ts` | 改造复用 | 新增人员管理与家庭管理 DTO / Payload 类型（或拆至独立类型文件再 re-export） |
| `antd` 6 / `lucide-react` | 直接复用 | 遵循 `RoleManagementPanel` 的毛玻璃容器、Tag、Modal、Popconfirm、Table 风格 |

### 3.2 新增与修改文件清单（单文件硬上限 ≤ 500 行）
| 路径 | 类型 | 职责边界 / Props 与对外接口 | 预估行数 |
|---|---|---|---|
| `backend/src/rbac/rbac.constants.ts` | 修改 | 新增 `users`、`families` 菜单模块种子项 | ~65 行 |
| `backend/src/database/migrations/1766310000000-AddUsersAndFamiliesMenuModules.ts` | 新增 | 幂等写入/回滚 `users` 与 `families` 菜单模块记录 | ~65 行 |
| `frontend/src/types/management.ts` | 新增 | 人员管理与家庭管理专属 DTO、表单及查询类型 | ~140 行 |
| `frontend/src/api/users.ts` | 新增 | `/api/v1/users` 全部管理端接口封装（list/get/create/update/resetPassword） | ~65 行 |
| `frontend/src/api/families.ts` | 新增 | `/api/v1/families` 全部接口封装（CRUD/touch/join/members/transfer/invitations/settings） | ~145 行 |
| `frontend/src/stores/useAuthStore.ts` | 修改 | 新增 `setFamilies` 与 `refreshFamilies` 供家庭变更同步 | ~260 行 |
| `frontend/src/constants/systemModules.ts` | 修改 | 新增 `Home` 图标映射、注册 `users` 与 `families` | ~115 行 |
| `frontend/src/components/menu/SystemMenuPanel.tsx` | 修改 | 路由分发渲染 `UsersManagementPanel` 与 `FamilyManagementPanel` | ~445 行 |
| `frontend/src/components/users/UsersManagementPanel.tsx` | 新增 | 人员管理主面板（工具栏、筛选、表格、游标分页、403 提示） | ~280 行 |
| `frontend/src/components/users/UserFormModal.tsx` | 新增 | 新建/编辑人员弹窗表单组件 | ~180 行 |
| `frontend/src/components/users/ResetPasswordModal.tsx` | 新增 | 管理员重置密码弹窗组件 | ~110 行 |
| `frontend/src/components/families/FamilyManagementPanel.tsx` | 新增 | 家庭管理主面板（左右分栏、家庭列表、详情头、页签容器） | ~290 行 |
| `frontend/src/components/families/FamilyFormModals.tsx` | 新增 | 创建/编辑家庭弹窗、邀请码加入弹窗 | ~190 行 |
| `frontend/src/components/families/FamilyMembersTab.tsx` | 新增 | 家庭成员管理页签（列表、添加成员、改角色/别名、移除、转让房主） | ~290 行 |
| `frontend/src/components/families/FamilyInvitationsTab.tsx` | 新增 | 家庭邀请码管理页签（列表、创建、复制、撤销） | ~240 行 |
| `frontend/src/components/families/FamilySettingsTab.tsx` | 新增 | 家庭设置页签（KV 列表、新增/编辑 JSON 校验、删除） | ~210 行 |

### 3.3 组件依赖关系与数据流
```
SystemMenuPanel
 ├── UsersManagementPanel (state: items, nextCursor, filters, loading, error403)
 │    ├── UserFormModal (props: open, timeMode, editingUser, currentUserId, onClose, onSaved)
 │    └── ResetPasswordModal (props: open, targetUser, onClose, onSuccess)
 └── FamilyManagementPanel (state: families, selectedFamilyId, detail, loading)
      ├── FamilyFormModals (CreateEditFamilyModal / JoinFamilyModal)
      ├── FamilyMembersTab (props: familyId, myRole, currentUserId, timeMode, onChanged)
      ├── FamilyInvitationsTab (props: familyId, myRole, timeMode)
      └── FamilySettingsTab (props: familyId, myRole, timeMode)
```
数据流统一遵循：UI 操作 → `api/users.ts` 或 `api/families.ts` → 失败经 `formatApiErrorMessage` 提示 → 成功刷新列表/详情；家庭列表变动同步调用 `useAuthStore.setFamilies`。

## 4. 数据库修改方案

不新增表、不修改现有表结构，仅向 `menu_modules` 表幂等补充两条系统内置菜单记录：
- `code = 'users'`, `name = '人员管理'`, `description = '系统账号查询、创建与状态管理'`, `icon = 'Users'`, `gradient = 'from-emerald-500 to-teal-600'`, `glow = 'shadow-emerald-500/35'`, `sort_order = 60`, `is_enabled = true`, `is_system = true`
- `code = 'families'`, `name = '家庭管理'`, `description = '家庭信息、成员、邀请码与设置'`, `icon = 'Home'`, `gradient = 'from-orange-500 to-amber-600'`, `glow = 'shadow-orange-500/35'`, `sort_order = 62`, `is_enabled = true`, `is_system = true`

使用 `ON CONFLICT ("code") DO UPDATE` 保持幂等；`down` 中删除这两条记录。

## 5. 接口定义（对齐现有后端）

### 5.1 人员管理（`/api/v1/users`，需超级管理员 `role='admin'`）
- `GET /api/v1/users?limit=20&cursor=<uuid>&status=<active|disabled>&role=<user|admin>&search=<keyword>` → `{ items: UserInfo[], nextCursor: string | null }`
- `GET /api/v1/users/:id` → `UserInfo`
- `POST /api/v1/users` `{ username, password, nickname?, avatar?, email?, phone?, role: 'user', status }` → `UserInfo`
- `PATCH /api/v1/users/:id` `{ nickname?, avatar?, email?, phone?, status? }` → `UserInfo`
- `POST /api/v1/users/:id/reset-password` `{ newPassword }` → `204 No Content`

### 5.2 家庭管理（`/api/v1/families`，所有登录用户可用，具体写操作由后端 `FamilyPolicy` 校验）
- `GET /api/v1/families` → `FamilySummary[]`
- `POST /api/v1/families` `{ name, avatar?, description? }` → `FamilyDetail`
- `POST /api/v1/families/join` `{ code, alias? }` → `FamilyDetail`
- `GET /api/v1/families/:familyId` → `FamilyDetail`
- `PATCH /api/v1/families/:familyId` `{ name?, avatar?, description? }` → `FamilyDetail`
- `DELETE /api/v1/families/:familyId` → `204 No Content`
- `POST /api/v1/families/:familyId/touch` → `204 No Content`
- `GET /api/v1/families/:familyId/members` → `FamilyMember[]`
- `POST /api/v1/families/:familyId/members` `{ userId? | username?, role: 'admin' | 'member', alias? }` → `FamilyMember`
- `PATCH /api/v1/families/:familyId/members/:userId` `{ role?, alias? }` → `FamilyMember`
- `DELETE /api/v1/families/:familyId/members/:userId` → `204 No Content`
- `POST /api/v1/families/:familyId/transfer-ownership` `{ newOwnerUserId }` → `204 No Content`
- `GET /api/v1/families/:familyId/invitations` → `FamilyInvitation[]`
- `POST /api/v1/families/:familyId/invitations` `{ role: 'admin' | 'member', maxUses?, expiresInHours }` → `FamilyInvitation`
- `DELETE /api/v1/families/:familyId/invitations/:invitationId` → `204 No Content`
- `GET /api/v1/families/:familyId/settings` → `FamilySetting[]`
- `PUT /api/v1/families/:familyId/settings/:key` `{ value }` → `FamilySetting`
- `DELETE /api/v1/families/:familyId/settings/:key` → `204 No Content`

## 6. 测试功能点

### 人员管理
1. 超级管理员打开人员管理：正常展示列表、关键字/状态/角色筛选、游标加载更多。
2. 新建普通用户：表单校验（用户名规则、密码 ≥8 位、邮箱格式）、提交成功刷新列表。
3. 编辑用户：修改昵称/邮箱/手机号/状态；超管账号禁止修改状态；当前登录账号禁止禁用自己。
4. 快捷启停：普通用户启停弹确认框并同步后端。
5. 重置密码：两次密码一致校验、提交成功提示会话已吊销。
6. 非超管访问时遇到 403 友好展示无权限状态，不崩溃。

### 家庭管理
7. 无家庭用户展示空态并可发起「创建家庭」或「邀请码加入」。
8. 创建家庭后左侧列表出现新家庭、自动选中，顶部栏家庭标签同步更新。
9. 编辑/删除家庭：仅 Owner/Admin 可编辑，仅 Owner 可删除；删除后自动切换或回到空态并同步顶部栏。
10. 成员管理：添加成员（用户名/UUID）、修改成员别名与角色、移除成员、转让房主（转让后 `myRole` 刷新）。
11. 邀请码管理：创建邀请码（支持限制次数/过期小时数）、复制邀请码、撤销邀请码、状态正确区分（有效/已撤销/已过期）。
12. 家庭设置：新增/编辑设置（JSON 格式校验与纯文本兼容）、删除设置（仅 Owner/Admin 可见删除）。
13. 昼夜三种主题（day/dusk/night）与移动端/宽屏响应式布局均正常可读。

### 回归与工程校验
14. 原有「角色管理」「权限管理」模块打开、切换、返回菜单及底部最近访问 Dock 正常。
15. 前端 `pnpm typecheck` 与 `pnpm build` 通过。
16. 后端 `pnpm build` 与 `pnpm test` 通过。
17. 所有本次新增/修改文件行数均 ≤ 500 行。

## 7. 模糊点与决策记录

- **可行性评估**：当前后端已具备完整的 `/api/v1/users` 与 `/api/v1/families` REST 接口，前端已有成熟的 `SystemMenuPanel` 嵌入式模块架构，成本合理、完全可行。
- **决策 1（菜单接入方式）**：用户选择「前后端同步补齐菜单种子与迁移」，即更新 `SEED_MENU_MODULES` + 新增幂等迁移 `1766310000000-AddUsersAndFamiliesMenuModules.ts`，前端同步注册 `users` 与 `families`。
- **决策 2（功能覆盖范围）**：用户选择「完整覆盖后端现有能力」，即人员管理包含列表/筛选/分页/新建/编辑/启停/重置密码；家庭管理包含列表/创建/邀请码加入/详情/成员管理/转让房主/邀请码管理/家庭设置。
- **代码注释规范**：遵循项目 `AGENTS.md`，所有新增代码与 JSDoc 注释优先使用简体中文。
