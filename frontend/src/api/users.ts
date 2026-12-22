// ============================================================================
// 人员管理端 API 封装（对应后端 /api/v1/users）
// ============================================================================

import type { UserInfo } from '@/types';
import type {
  AdminCreateUserPayload,
  AdminResetPasswordPayload,
  AdminUpdateUserPayload,
  CursorPage,
  ListUsersQuery,
} from '@/types/management';
import { apiRequest } from './client';

/** 分页查询系统人员列表（支持游标分页与多条件筛选） */
export function fetchUsers(query?: ListUsersQuery): Promise<CursorPage<UserInfo>> {
  const params = new URLSearchParams();
  if (query) {
    if (query.limit !== undefined) {
      params.set('limit', String(query.limit));
    }
    if (query.cursor !== undefined && query.cursor !== '') {
      params.set('cursor', query.cursor);
    }
    if (query.status !== undefined && query.status !== ('' as ListUsersQuery['status'])) {
      params.set('status', query.status);
    }
    if (query.role !== undefined && query.role !== ('' as ListUsersQuery['role'])) {
      params.set('role', query.role);
    }
    if (query.search !== undefined) {
      const trimmed = query.search.trim();
      if (trimmed !== '') {
        params.set('search', trimmed);
      }
    }
  }
  const qs = params.toString();
  return apiRequest<CursorPage<UserInfo>>(qs ? `/api/v1/users?${qs}` : '/api/v1/users', {
    method: 'GET',
    auth: true,
  });
}

/** 按用户 ID 获取单个人员详情 */
export function fetchUserById(userId: string): Promise<UserInfo> {
  return apiRequest<UserInfo>(`/api/v1/users/${userId}`, {
    method: 'GET',
    auth: true,
  });
}

/** 管理员新建普通用户账号 */
export function createUser(payload: AdminCreateUserPayload): Promise<UserInfo> {
  return apiRequest<UserInfo>('/api/v1/users', {
    method: 'POST',
    auth: true,
    body: payload,
  });
}

/** 管理员更新指定人员资料或启停状态 */
export function updateUser(userId: string, payload: AdminUpdateUserPayload): Promise<UserInfo> {
  return apiRequest<UserInfo>(`/api/v1/users/${userId}`, {
    method: 'PATCH',
    auth: true,
    body: payload,
  });
}

/** 管理员重置指定人员密码（后端会吊销该账号已有会话） */
export function resetUserPassword(
  userId: string,
  payload: AdminResetPasswordPayload
): Promise<void> {
  return apiRequest<void>(`/api/v1/users/${userId}/reset-password`, {
    method: 'POST',
    auth: true,
    body: payload,
  });
}
