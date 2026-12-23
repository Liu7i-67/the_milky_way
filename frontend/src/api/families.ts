// ============================================================================
// 家庭管理 API 封装（对应后端 /api/v1/families）
// ============================================================================

import type { FamilySummary } from '@/types';
import type {
  AddFamilyMemberPayload,
  CreateFamilyPayload,
  CreateInvitationPayload,
  FamilyDetail,
  FamilyInvitation,
  FamilyMember,
  FamilyMemberLookupResult,
  FamilySetting,
  JoinFamilyPayload,
  UpdateFamilyMemberPayload,
  UpdateFamilyPayload,
} from '@/types/management';
import { apiRequest } from './client';

/** 获取当前登录用户所属的全部家庭摘要列表 */
export function fetchMyFamilies(): Promise<FamilySummary[]> {
  return apiRequest<FamilySummary[]>('/api/v1/families', {
    method: 'GET',
    auth: true,
  });
}

/** 获取指定家庭的详细信息 */
export function fetchFamilyDetail(familyId: string): Promise<FamilyDetail> {
  return apiRequest<FamilyDetail>(`/api/v1/families/${familyId}`, {
    method: 'GET',
    auth: true,
  });
}

/** 创建新家庭，创建者自动成为房主（owner） */
export function createFamily(payload: CreateFamilyPayload): Promise<FamilyDetail> {
  return apiRequest<FamilyDetail>('/api/v1/families', {
    method: 'POST',
    auth: true,
    body: payload,
  });
}

/** 更新家庭基础信息（名称、头像、描述） */
export function updateFamily(
  familyId: string,
  payload: UpdateFamilyPayload
): Promise<FamilyDetail> {
  return apiRequest<FamilyDetail>(`/api/v1/families/${familyId}`, {
    method: 'PATCH',
    auth: true,
    body: payload,
  });
}

/** 删除指定家庭（仅房主可操作） */
export function deleteFamily(familyId: string): Promise<void> {
  return apiRequest<void>(`/api/v1/families/${familyId}`, {
    method: 'DELETE',
    auth: true,
  });
}

/** 上报访问指定家庭，更新成员最近访问时间 */
export function touchFamily(familyId: string): Promise<void> {
  return apiRequest<void>(`/api/v1/families/${familyId}/touch`, {
    method: 'POST',
    auth: true,
  });
}

/** 通过邀请码加入家庭 */
export function joinFamilyByCode(payload: JoinFamilyPayload): Promise<FamilyDetail> {
  return apiRequest<FamilyDetail>('/api/v1/families/join', {
    method: 'POST',
    auth: true,
    body: payload,
  });
}

/** 获取指定家庭的成员列表 */
export function fetchFamilyMembers(familyId: string): Promise<FamilyMember[]> {
  return apiRequest<FamilyMember[]>(`/api/v1/families/${familyId}/members`, {
    method: 'GET',
    auth: true,
  });
}

/** 添加成员前按用户名或 UUID 查询校验目标账号是否存在 */
export function lookupFamilyMember(
  familyId: string,
  params: { userId?: string; username?: string }
): Promise<FamilyMemberLookupResult> {
  const sp = new URLSearchParams();
  if (params.userId?.trim()) {
    sp.set('userId', params.userId.trim());
  }
  if (params.username?.trim()) {
    sp.set('username', params.username.trim().toLowerCase());
  }
  return apiRequest<FamilyMemberLookupResult>(
    `/api/v1/families/${familyId}/members/lookup?${sp.toString()}`,
    {
      method: 'GET',
      auth: true,
    }
  );
}

/** 管理员直接向家庭添加成员（按用户 ID 或用户名） */
export function addFamilyMember(
  familyId: string,
  payload: AddFamilyMemberPayload
): Promise<FamilyMember> {
  return apiRequest<FamilyMember>(`/api/v1/families/${familyId}/members`, {
    method: 'POST',
    auth: true,
    body: payload,
  });
}

/** 更新指定家庭成员的角色或别名 */
export function updateFamilyMember(
  familyId: string,
  userId: string,
  payload: UpdateFamilyMemberPayload
): Promise<FamilyMember> {
  return apiRequest<FamilyMember>(`/api/v1/families/${familyId}/members/${userId}`, {
    method: 'PATCH',
    auth: true,
    body: payload,
  });
}

/** 从家庭中移除指定成员 */
export function removeFamilyMember(familyId: string, userId: string): Promise<void> {
  return apiRequest<void>(`/api/v1/families/${familyId}/members/${userId}`, {
    method: 'DELETE',
    auth: true,
  });
}

/** 将家庭房主身份转让给指定成员 */
export function transferFamilyOwnership(familyId: string, newOwnerUserId: string): Promise<void> {
  return apiRequest<void>(`/api/v1/families/${familyId}/transfer-ownership`, {
    method: 'POST',
    auth: true,
    body: { newOwnerUserId },
  });
}

/** 获取指定家庭的邀请码列表 */
export function fetchFamilyInvitations(familyId: string): Promise<FamilyInvitation[]> {
  return apiRequest<FamilyInvitation[]>(`/api/v1/families/${familyId}/invitations`, {
    method: 'GET',
    auth: true,
  });
}

/** 创建家庭邀请码 */
export function createFamilyInvitation(
  familyId: string,
  payload: CreateInvitationPayload
): Promise<FamilyInvitation> {
  return apiRequest<FamilyInvitation>(`/api/v1/families/${familyId}/invitations`, {
    method: 'POST',
    auth: true,
    body: payload,
  });
}

/** 撤销指定家庭邀请码 */
export function revokeFamilyInvitation(familyId: string, invitationId: string): Promise<void> {
  return apiRequest<void>(`/api/v1/families/${familyId}/invitations/${invitationId}`, {
    method: 'DELETE',
    auth: true,
  });
}

/** 获取指定家庭的全部键值设置 */
export function fetchFamilySettings(familyId: string): Promise<FamilySetting[]> {
  return apiRequest<FamilySetting[]>(`/api/v1/families/${familyId}/settings`, {
    method: 'GET',
    auth: true,
  });
}

/** 新增或更新指定键名的家庭设置（键名做 URL 编码防止特殊字符破坏路由） */
export function upsertFamilySetting(
  familyId: string,
  key: string,
  value: unknown
): Promise<FamilySetting> {
  return apiRequest<FamilySetting>(
    `/api/v1/families/${familyId}/settings/${encodeURIComponent(key)}`,
    {
      method: 'PUT',
      auth: true,
      body: { value },
    }
  );
}

/** 删除指定键名的家庭设置（键名做 URL 编码防止特殊字符破坏路由） */
export function deleteFamilySetting(familyId: string, key: string): Promise<void> {
  return apiRequest<void>(`/api/v1/families/${familyId}/settings/${encodeURIComponent(key)}`, {
    method: 'DELETE',
    auth: true,
  });
}
