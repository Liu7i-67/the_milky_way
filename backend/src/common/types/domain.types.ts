export const USER_ROLES = ['user', 'admin'] as const;
/** 系统账号性质：'user' 普通用户 | 'admin' 超级管理员（仅允许通过 SQL 修改） */
export type UserRole = (typeof USER_ROLES)[number];

export const DATA_SCOPES = ['self', 'all'] as const;
/** 数据权限级别：'self' 我创建的 | 'all' 全部 */
export type DataScope = (typeof DATA_SCOPES)[number];

/** 数据权限级别权重（数值越大权限范围越高，聚合时取最大值） */
export const DATA_SCOPE_RANK: Record<DataScope, number> = {
  self: 10,
  all: 20,
};

export const USER_STATUSES = ['active', 'disabled'] as const;
/** 账号状态：'active' 正常 | 'disabled' 已禁用 */
export type UserStatus = (typeof USER_STATUSES)[number];

export const FAMILY_ROLES = ['owner', 'admin', 'member', 'guest'] as const;
/** 家庭内部成员角色 */
export type FamilyRole = (typeof FAMILY_ROLES)[number];

export const FAMILY_INVITE_ROLES = ['admin', 'member', 'guest'] as const;
/** 邀请加入家庭时允许赋予的角色 */
export type FamilyInviteRole = (typeof FAMILY_INVITE_ROLES)[number];

export const IDENTITY_PROVIDERS = [
  'wechat_miniapp',
  'wechat_app',
  'apple',
  'github',
] as const;
/** 第三方身份提供方标识 */
export type IdentityProvider = (typeof IDENTITY_PROVIDERS)[number];

/** 家庭成员角色权重（用于层级校验） */
export const FAMILY_ROLE_RANK: Record<FamilyRole, number> = {
  owner: 40,
  admin: 30,
  member: 20,
  guest: 10,
};

/** 系统内置菜单模块权限动作 */
export const PERMISSION_ACTIONS = [
  'view',
  'create',
  'update',
  'delete',
] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

/** 系统内置超级管理员角色编码（禁止通过接口创建、修改或删除） */
export const SUPER_ADMIN_ROLE_CODE = 'super_admin';
