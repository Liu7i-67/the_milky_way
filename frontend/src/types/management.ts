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
