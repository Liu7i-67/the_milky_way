import type {
  CreateRolePayload,
  MenuModuleDTO,
  ModulePermissionItem,
  RbacUserSummary,
  RecentModuleAccessDTO,
  RoleDTO,
  SetUserAccessPayload,
  UpdateRolePayload,
  UserAccessContext,
} from '@/types';
import { apiRequest } from './client';

/** 登录后拉取当前用户可见的菜单信息、操作权限、数据权限与最近访问模块 */
export function fetchMyAccess(): Promise<UserAccessContext> {
  return apiRequest<UserAccessContext>('/api/v1/auth/access', {
    method: 'GET',
    auth: true,
  });
}

/** 记录用户访问某个功能模块，并返回最新 3 个最近访问模块 */
export function recordMenuAccess(moduleCode: string): Promise<RecentModuleAccessDTO[]> {
  return apiRequest<RecentModuleAccessDTO[]>('/api/v1/menus/access', {
    method: 'POST',
    auth: true,
    body: { moduleCode },
  });
}

/** 查询当前用户最近访问的 3 个功能模块 */
export function fetchRecentModules(): Promise<RecentModuleAccessDTO[]> {
  return apiRequest<RecentModuleAccessDTO[]>('/api/v1/menus/recent', {
    method: 'GET',
    auth: true,
  });
}

/** 获取全部启用的菜单功能模块（供权限配置页面使用） */
export function fetchAllMenuModules(): Promise<MenuModuleDTO[]> {
  return apiRequest<MenuModuleDTO[]>('/api/v1/rbac/modules', {
    method: 'GET',
    auth: true,
  });
}

/** 查询角色列表（受后端数据权限「全部 / 我创建的」过滤） */
export function fetchRoles(): Promise<RoleDTO[]> {
  return apiRequest<RoleDTO[]>('/api/v1/rbac/roles', {
    method: 'GET',
    auth: true,
  });
}

/** 创建业务角色（后端禁止创建超级管理员角色） */
export function createRole(payload: CreateRolePayload): Promise<RoleDTO> {
  return apiRequest<RoleDTO>('/api/v1/rbac/roles', {
    method: 'POST',
    auth: true,
    body: payload,
  });
}

/** 更新业务角色（后端禁止修改超级管理员与系统内置角色） */
export function updateRole(roleId: string, payload: UpdateRolePayload): Promise<RoleDTO> {
  return apiRequest<RoleDTO>(`/api/v1/rbac/roles/${roleId}`, {
    method: 'PATCH',
    auth: true,
    body: payload,
  });
}

/** 删除业务角色 */
export function deleteRole(roleId: string): Promise<void> {
  return apiRequest<void>(`/api/v1/rbac/roles/${roleId}`, {
    method: 'DELETE',
    auth: true,
  });
}

/** 保存指定角色的菜单权限配置 */
export function saveRolePermissions(
  roleId: string,
  permissions: ModulePermissionItem[]
): Promise<ModulePermissionItem[]> {
  return apiRequest<ModulePermissionItem[]>(`/api/v1/rbac/roles/${roleId}/permissions`, {
    method: 'PUT',
    auth: true,
    body: { permissions },
  });
}

/** 查询人员及其聚合权限详情列表 */
export function fetchRbacUsers(): Promise<RbacUserSummary[]> {
  return apiRequest<RbacUserSummary[]>('/api/v1/rbac/users', {
    method: 'GET',
    auth: true,
  });
}

/** 保存指定普通用户的关联角色、直授数据权限与直授菜单权限 */
export function saveUserAccess(
  userId: string,
  payload: SetUserAccessPayload
): Promise<RbacUserSummary> {
  return apiRequest<RbacUserSummary>(`/api/v1/rbac/users/${userId}/access`, {
    method: 'PUT',
    auth: true,
    body: payload,
  });
}
