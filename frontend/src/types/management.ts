// ============================================================================
// 人员管理与家庭管理模块专属类型定义（严格对齐后端 /api/v1/users 与 /api/v1/families 契约）
// ============================================================================

import type { FamilyRole, FamilySummary, UserInfo, UserRole, UserStatus } from '@/types';

// 复导出基础共享类型，便于管理模块统一引用
export type { FamilyRole, FamilySummary, UserInfo, UserRole, UserStatus };

/** 游标分页响应结构 */
export interface CursorPage<T> {
  /** 当前页数据列表 */
  items: T[];
  /** 下一页游标；为 null 时表示已无更多数据 */
  nextCursor: string | null;
}

/** 人员列表查询参数 */
export interface ListUsersQuery {
  /** 每页数量上限 */
  limit?: number;
  /** 游标 UUID（用于加载下一页） */
  cursor?: string;
  /** 账号状态筛选 */
  status?: UserStatus;
  /** 账号角色筛选 */
  role?: UserRole;
  /** 关键字搜索（匹配用户名或昵称） */
  search?: string;
}

/** 管理员新建普通用户请求载荷 */
export interface AdminCreateUserPayload {
  /** 登录用户名 */
  username: string;
  /** 初始登录密码（至少 8 位） */
  password: string;
  /** 用户昵称（可选） */
  nickname?: string;
  /** 头像地址（可选） */
  avatar?: string | null;
  /** 联系邮箱（可选） */
  email?: string | null;
  /** 联系电话（可选） */
  phone?: string | null;
  /** 账号角色：管理端新建固定为普通用户 */
  role: 'user';
  /** 初始账号状态 */
  status: UserStatus;
  /** 可选：新建时绑定的业务角色 ID 列表（不传则自动绑定当前默认角色） */
  roleIds?: string[];
}

/** 管理员更新人员信息请求载荷 */
export interface AdminUpdateUserPayload {
  /** 用户昵称 */
  nickname?: string;
  /** 头像地址 */
  avatar?: string | null;
  /** 联系邮箱 */
  email?: string | null;
  /** 联系电话 */
  phone?: string | null;
  /** 账号状态 */
  status?: UserStatus;
  /** 可选：覆盖更新该人员绑定的业务角色 ID 列表（超级管理员不可修改） */
  roleIds?: string[];
}

/** 管理员重置用户密码请求载荷 */
export interface AdminResetPasswordPayload {
  /** 新密码（至少 8 位） */
  newPassword: string;
}

/** 家庭详情信息 */
export interface FamilyDetail {
  /** 家庭 ID（UUID） */
  id: string;
  /** 家庭名称 */
  name: string;
  /** 家庭头像 URL */
  avatar: string | null;
  /** 家庭描述信息 */
  description: string | null;
  /** 创建者用户 ID */
  createdById: string | null;
  /** 家庭是否处于活跃状态 */
  isActive: boolean;
  /** 当前登录用户在该家庭中的角色 */
  myRole: FamilyRole;
  /** 当前登录用户在该家庭中的别名 */
  myAlias: string | null;
  /** 家庭成员总数 */
  memberCount: number;
  /** 创建时间（ISO 字符串） */
  createdAt: string;
  /** 最近更新时间（ISO 字符串） */
  updatedAt: string;
}

/** 家庭成员信息 */
export interface FamilyMember {
  /** 成员记录 ID（UUID） */
  id: string;
  /** 所属家庭 ID */
  familyId: string;
  /** 用户 ID */
  userId: string;
  /** 用户名 */
  username: string;
  /** 用户昵称 */
  nickname: string;
  /** 用户头像 URL */
  avatar: string | null;
  /** 成员在家庭中的角色 */
  role: FamilyRole;
  /** 成员在家庭中的别名/称呼 */
  alias: string | null;
  /** 最近访问该家庭的时间（ISO 字符串） */
  lastAccessAt: string | null;
  /** 加入家庭时间（ISO 字符串） */
  joinedAt: string;
}

/** 家庭邀请码记录 */
export interface FamilyInvitation {
  /** 邀请码记录 ID（UUID） */
  id: string;
  /** 所属家庭 ID */
  familyId: string;
  /** 邀请码字符串 */
  code: string;
  /** 通过该邀请码加入时授予的角色 */
  role: 'admin' | 'member';
  /** 最大可使用次数；为 null 表示不限次数 */
  maxUses: number | null;
  /** 已使用次数 */
  usedCount: number;
  /** 过期时间（ISO 字符串） */
  expiresAt: string;
  /** 撤销时间（ISO 字符串）；为 null 表示未撤销 */
  revokedAt: string | null;
  /** 创建时间（ISO 字符串） */
  createdAt: string;
}

/** 家庭自定义键值设置项 */
export interface FamilySetting {
  /** 设置项键名 */
  key: string;
  /** 设置项值（支持任意 JSON 结构） */
  value: unknown;
  /** 最近修改人用户 ID */
  updatedById: string | null;
  /** 最近更新时间（ISO 字符串） */
  updatedAt: string;
}

/** 创建家庭请求载荷 */
export interface CreateFamilyPayload {
  /** 家庭名称 */
  name: string;
  /** 家庭头像 URL（可选） */
  avatar?: string | null;
  /** 家庭描述（可选） */
  description?: string | null;
}

/** 更新家庭信息请求载荷 */
export interface UpdateFamilyPayload {
  /** 家庭名称 */
  name?: string;
  /** 家庭头像 URL */
  avatar?: string | null;
  /** 家庭描述 */
  description?: string | null;
}

/** 通过邀请码加入家庭请求载荷 */
export interface JoinFamilyPayload {
  /** 邀请码 */
  code: string;
  /** 加入后使用的家庭别名（可选） */
  alias?: string | null;
}

/** 管理员直接添加家庭成员请求载荷 */
export interface AddFamilyMemberPayload {
  /** 目标用户 ID（与 username 二选一） */
  userId?: string;
  /** 目标用户名（与 userId 二选一） */
  username?: string;
  /** 授予的家庭角色 */
  role: 'admin' | 'member';
  /** 家庭别名/称呼（可选） */
  alias?: string | null;
}

/** 添加家庭成员前的账号存在性查询校验结果 */
export interface FamilyMemberLookupResult {
  /** 是否查找到对应启用账号 */
  found: boolean;
  /** 该账号是否已是当前家庭的成员 */
  alreadyMember: boolean;
  /** 命中的账号基本信息 */
  user: {
    id: string;
    username: string;
    nickname: string;
    avatar: string | null;
    status: UserStatus;
  } | null;
}

/** 更新家庭成员角色或别名请求载荷 */
export interface UpdateFamilyMemberPayload {
  /** 新的家庭角色 */
  role?: FamilyRole;
  /** 新的家庭别名/称呼 */
  alias?: string | null;
}

/** 创建家庭邀请码请求载荷 */
export interface CreateInvitationPayload {
  /** 加入后授予的家庭角色 */
  role: 'admin' | 'member';
  /** 最大可使用次数（不填或 null 表示不限） */
  maxUses?: number | null;
  /** 有效时长（小时） */
  expiresInHours: number;
}

// ============================================================================
// 通用数据字典模块类型定义（严格对齐后端 /api/v1/data-dict 契约）
// ============================================================================

/** 数据字典作用域筛选范围：global 系统全局 / family 家庭私有 / all 全部 */
export type DataDictScope = 'global' | 'family' | 'all';

/** 数据字典关联人员简要展示信息 */
export interface DataDictUserBrief {
  /** 用户 ID（UUID） */
  id: string;
  /** 展示名称（优先取昵称，否则回退用户名） */
  displayName: string;
}

/** 数据字典分类 DTO（只读，随字典项事务自动创建与回收） */
export interface DataDictCategoryDTO {
  /** 分类 ID（UUID） */
  id: string;
  /** 所属家庭 ID；为 null 表示系统全局分类 */
  familyId: string | null;
  /** 分类名称 */
  name: string;
  /** 该分类下的字典项总数 */
  itemCount: number;
  /** 该分类下已启用的字典项数量 */
  enabledItemCount: number;
  /** 创建时间（ISO 8601 字符串） */
  createdAt: string;
  /** 最近更新时间（ISO 8601 字符串） */
  updatedAt: string;
}

/** 数据字典项 DTO */
export interface DataDictItemDTO {
  /** 字典项 ID（UUID） */
  id: string;
  /** 所属家庭 ID；为 null 表示系统全局字典项 */
  familyId: string | null;
  /** 所属分类 ID（UUID） */
  categoryId: string;
  /** 所属分类名称 */
  categoryName: string;
  /** 字典项标题（同一分类内唯一） */
  title: string;
  /** 参数值（纯文本） */
  value: string;
  /** 备注说明（纯文本） */
  remark: string;
  /** 排序权重（数值越小越靠前） */
  sortOrder: number;
  /** 是否启用：true 启用 / false 停用 */
  isEnabled: boolean;
  /** 创建人用户 ID（可为空） */
  createdBy: string | null;
  /** 创建人简要信息（可为空） */
  creator: DataDictUserBrief | null;
  /** 最后编辑人用户 ID（可为空） */
  updatedBy: string | null;
  /** 最后编辑人简要信息（可为空） */
  updater: DataDictUserBrief | null;
  /** 创建时间（ISO 8601 字符串） */
  createdAt: string;
  /** 最近更新时间（ISO 8601 字符串） */
  updatedAt: string;
}

/** 数据字典项列表响应结构（兼容分页与不分页模式） */
export interface DataDictItemListResponse {
  /** 当前返回的字典项列表 */
  items: DataDictItemDTO[];
  /** 满足筛选条件的记录总数 */
  total: number;
  /** 当前页码；不分页模式下为 null */
  page: number | null;
  /** 每页条数；不分页模式下为 null */
  pageSize: number | null;
  /** 总页数；不分页模式下为 null */
  totalPages: number | null;
  /** 不分页模式下是否触发后端上限截断（默认上限 1000 条） */
  truncated: boolean;
}

/** 数据字典家庭下拉选项 */
export interface DataDictFamilyOption {
  /** 家庭 ID（UUID） */
  id: string;
  /** 家庭名称 */
  name: string;
  /** 家庭是否处于启用状态 */
  isActive: boolean;
}

/** 查询数据字典分类列表参数 */
export interface ListDataDictCategoriesQuery {
  /** 指定家庭 ID（UUID） */
  familyId?: string;
  /** 作用域筛选 */
  scope?: DataDictScope;
  /** 分类名称模糊关键字 */
  keyword?: string;
  /** 是否仅返回存在启用字典项的分类 */
  onlyEnabled?: boolean;
}

/** 查询数据字典项列表参数 */
export interface ListDataDictItemsQuery {
  /** 是否启用分页（默认 true） */
  paginated?: boolean;
  /** 页码（从 1 开始） */
  page?: number;
  /** 每页条数（1~100） */
  pageSize?: number;
  /** 指定家庭 ID（UUID） */
  familyId?: string;
  /** 作用域筛选 */
  scope?: DataDictScope;
  /** 指定分类 ID（UUID） */
  categoryId?: string;
  /** 精确分类名称 */
  categoryName?: string;
  /** 启用状态筛选 */
  isEnabled?: boolean;
  /** 标题模糊关键字 */
  title?: string;
  /** 参数值模糊关键字 */
  value?: string;
  /** 备注模糊关键字 */
  remark?: string;
  /** 创建人用户 ID（UUID） */
  createdBy?: string;
  /** 最后编辑人用户 ID（UUID） */
  updatedBy?: string;
  /** 创建时间起（ISO 8601 字符串） */
  createdFrom?: string;
  /** 创建时间止（ISO 8601 字符串） */
  createdTo?: string;
  /** 更新时间起（ISO 8601 字符串） */
  updatedFrom?: string;
  /** 更新时间止（ISO 8601 字符串） */
  updatedTo?: string;
  /** 排序字段 */
  sortBy?: 'sortOrder' | 'createdAt' | 'updatedAt' | 'title';
  /** 排序方向 */
  sortOrder?: 'asc' | 'desc';
}

/** 新建数据字典项请求载荷 */
export interface CreateDataDictItemPayload {
  /** 所属家庭 ID；留空或 null 表示系统全局字典项 */
  familyId?: string | null;
  /** 所属分类名称（不存在时事务内自动创建） */
  categoryName: string;
  /** 字典项标题（同一分类内唯一） */
  title: string;
  /** 参数值（纯文本，可选） */
  value?: string;
  /** 备注说明（纯文本，可选） */
  remark?: string;
  /** 排序权重（整数，越小越靠前，默认 0） */
  sortOrder?: number;
  /** 是否启用（默认 true） */
  isEnabled?: boolean;
}

/** 编辑数据字典项请求载荷（不支持修改 familyId） */
export interface UpdateDataDictItemPayload {
  /** 所属分类名称（切换时自动创建新分类并回收空旧分类） */
  categoryName?: string;
  /** 字典项标题（同一分类内唯一） */
  title?: string;
  /** 参数值（纯文本） */
  value?: string;
  /** 备注说明（纯文本） */
  remark?: string;
  /** 排序权重（整数，越小越靠前） */
  sortOrder?: number;
  /** 是否启用 */
  isEnabled?: boolean;
}
