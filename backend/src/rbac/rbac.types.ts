import type { DataScope, UserRole } from '../common/types/domain.types.js';
import type { ModuleActionDefinition } from './rbac.constants.js';

/** 单个菜单模块的生效操作权限 */
export interface EffectiveModulePermission {
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  /** 生效的细粒度操作级权限编码列表 */
  actions: string[];
}

/** 菜单模块展示对象 */
export interface MenuModuleResponse {
  id: string;
  code: string;
  name: string;
  description: string;
  icon: string;
  gradient: string;
  glow: string;
  sortOrder: number;
  isEnabled: boolean;
  isSystem: boolean;
  /** 该模块支持配置的操作级权限列表 */
  availableActions: ModuleActionDefinition[];
}

/** 角色响应对象 */
export interface RoleResponse {
  id: string;
  code: string;
  name: string;
  description: string | null;
  dataScope: DataScope;
  isSystem: boolean;
  isEnabled: boolean;
  isDefault: boolean;
  createdBy: string | null;
  memberCount: number;
  permissions: ModulePermissionItemResponse[];
  createdAt: string;
  updatedAt: string;
}

/** 单条模块权限配置项 */
export interface ModulePermissionItemResponse {
  moduleCode: string;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  /** 已勾选的细粒度操作级权限编码列表 */
  actions: string[];
}

/** 账号简要信息（用于权限管理列表） */
export interface RbacUserSummaryResponse {
  id: string;
  username: string;
  nickname: string;
  role: UserRole;
  accountType: 'super_admin' | 'user';
  isSuperAdmin: boolean;
  status: 'active' | 'disabled';
  roles: Array<{ id: string; code: string; name: string; dataScope: DataScope; isSystem: boolean }>;
  directDataScope: DataScope | null;
  effectiveDataScope: DataScope;
  directPermissions: ModulePermissionItemResponse[];
  effectivePermissions: Record<string, EffectiveModulePermission>;
}

/** 用户最近访问的功能模块记录 */
export interface RecentModuleAccessResponse {
  moduleCode: string;
  visitedAt: string;
  visitCount: number;
  module: MenuModuleResponse;
}

/** 登录后拉取的完整菜单与权限上下文 */
export interface UserAccessContextResponse {
  userId: string;
  username: string;
  nickname: string;
  role: UserRole;
  accountType: 'super_admin' | 'user';
  isSuperAdmin: boolean;
  dataScope: DataScope;
  roles: Array<{
    id: string;
    code: string;
    name: string;
    dataScope: DataScope;
    isSystem: boolean;
  }>;
  menus: MenuModuleResponse[];
  permissions: Record<string, EffectiveModulePermission>;
  recentModules: RecentModuleAccessResponse[];
}
