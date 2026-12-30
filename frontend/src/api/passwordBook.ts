// ============================================================================
// 个人密码本模块 API 封装（对应后端 /api/v1/password-book，无需传入家庭 ID）
// ============================================================================

import { apiRequest } from './client';

/** 单条密码本记录 */
export interface PasswordBookEntryDTO {
  /** 字典项主键 ID */
  id: string;
  /** 名称（如网站或应用名称） */
  name: string;
  /** 登录账号 */
  account: string;
  /** 登录密码 */
  password: string;
  /** 登录地址（可选） */
  loginUrl: string;
  /** 备注（可选） */
  remark: string;
  /** 创建时间（ISO 8601 UTC 字符串） */
  createdAt: string;
  /** 最后更新时间（ISO 8601 UTC 字符串） */
  updatedAt: string;
}

/** 密码本列表查询响应 */
export interface PasswordBookListResponse {
  /** 密码记录列表 */
  items: PasswordBookEntryDTO[];
  /** 匹配到的总条数 */
  total: number;
}

/** 新增密码本记录请求载荷 */
export interface CreatePasswordBookPayload {
  /** 名称 */
  name: string;
  /** 登录账号 */
  account: string;
  /** 登录密码 */
  password: string;
  /** 登录地址（可选） */
  loginUrl?: string;
  /** 备注（可选） */
  remark?: string;
}

/** 更新密码本记录请求载荷 */
export interface UpdatePasswordBookPayload {
  /** 名称（可选） */
  name?: string;
  /** 登录账号（可选） */
  account?: string;
  /** 登录密码（可选） */
  password?: string;
  /** 登录地址（可选） */
  loginUrl?: string;
  /** 备注（可选） */
  remark?: string;
}

/** 查询当前登录用户的全部密码本记录 */
export function fetchPasswordBookList(keyword?: string): Promise<PasswordBookListResponse> {
  const params = new URLSearchParams();
  if (keyword?.trim()) {
    params.set('keyword', keyword.trim());
  }
  const qs = params.toString();
  return apiRequest<PasswordBookListResponse>(
    qs ? `/api/v1/password-book?${qs}` : '/api/v1/password-book',
    {
      method: 'GET',
      auth: true,
    },
  );
}

/** 新增一条密码本记录 */
export function createPasswordBookEntry(
  payload: CreatePasswordBookPayload,
): Promise<PasswordBookEntryDTO> {
  return apiRequest<PasswordBookEntryDTO>('/api/v1/password-book', {
    method: 'POST',
    auth: true,
    body: payload,
  });
}

/** 更新指定密码本记录 */
export function updatePasswordBookEntry(
  id: string,
  payload: UpdatePasswordBookPayload,
): Promise<PasswordBookEntryDTO> {
  return apiRequest<PasswordBookEntryDTO>(
    `/api/v1/password-book/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      auth: true,
      body: payload,
    },
  );
}

/** 删除指定密码本记录 */
export function deletePasswordBookEntry(id: string): Promise<void> {
  return apiRequest<void>(`/api/v1/password-book/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    auth: true,
  });
}
