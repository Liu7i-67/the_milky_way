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
  /** 当前页的密码记录列表 */
  items: PasswordBookEntryDTO[];
  /** 匹配到的总条数 */
  total: number;
  /** 当前页码（从 1 开始） */
  page: number;
  /** 每页条数 */
  pageSize: number;
  /** 总页数 */
  totalPages: number;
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

/** 分页查询当前登录用户的密码本记录 */
export function fetchPasswordBookList(
  keyword?: string,
  page = 1,
  pageSize = 12,
): Promise<PasswordBookListResponse> {
  const params = new URLSearchParams();
  if (keyword?.trim()) {
    params.set('keyword', keyword.trim());
  }
  params.set('page', String(page));
  params.set('pageSize', String(pageSize));
  const qs = params.toString();
  return apiRequest<PasswordBookListResponse>(`/api/v1/password-book?${qs}`, {
    method: 'GET',
    auth: true,
  });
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

/** 复制密码本内容后将该记录排到列表第一位（不改变业务内容，不立即触发前端刷新） */
export function promotePasswordBookEntry(id: string): Promise<PasswordBookEntryDTO> {
  return apiRequest<PasswordBookEntryDTO>(
    `/api/v1/password-book/${encodeURIComponent(id)}/promote`,
    {
      method: 'POST',
      auth: true,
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
