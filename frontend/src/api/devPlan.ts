// ============================================================================
// 开发计划模块 API 封装（对应后端 /api/v1/dev-plan，底层复用数据字典表）
// ============================================================================

import { apiRequest } from './client';

/** 开发计划完成状态筛选值 */
export type DevPlanStatusFilter = 'pending' | 'completed' | 'all';

/** 单条开发计划记录 */
export interface DevPlanEntryDTO {
  /** 字典项主键 ID */
  id: string;
  /** 计划标题（可空，未填写时为空字符串） */
  title: string;
  /** 开发计划内容（必填） */
  content: string;
  /** 是否已完成 */
  isCompleted: boolean;
  /** 创建时间（ISO 8601 UTC 字符串） */
  createdAt: string;
  /** 最后更新时间（ISO 8601 UTC 字符串） */
  updatedAt: string;
}

/** 开发计划列表查询响应 */
export interface DevPlanListResponse {
  /** 当前页的开发计划列表 */
  items: DevPlanEntryDTO[];
  /** 匹配到的总条数 */
  total: number;
  /** 当前页码（从 1 开始） */
  page: number;
  /** 每页条数 */
  pageSize: number;
  /** 总页数 */
  totalPages: number;
}

/** 新增开发计划请求载荷 */
export interface CreateDevPlanPayload {
  /** 计划标题（可选） */
  title?: string;
  /** 开发计划内容（必填） */
  content: string;
  /** 是否已完成（可选，默认 false） */
  isCompleted?: boolean;
}

/** 更新开发计划请求载荷 */
export interface UpdateDevPlanPayload {
  /** 计划标题（可选，可为空字符串） */
  title?: string;
  /** 开发计划内容（可选） */
  content?: string;
  /** 是否已完成（可选） */
  isCompleted?: boolean;
}

/** 分页查询当前登录用户的开发计划 */
export function fetchDevPlanList(params: {
  status: DevPlanStatusFilter;
  keyword?: string;
  page?: number;
  pageSize?: number;
}): Promise<DevPlanListResponse> {
  const qs = new URLSearchParams();
  qs.set('status', params.status);
  if (params.keyword?.trim()) {
    qs.set('keyword', params.keyword.trim());
  }
  qs.set('page', String(params.page ?? 1));
  qs.set('pageSize', String(params.pageSize ?? 20));
  return apiRequest<DevPlanListResponse>(`/api/v1/dev-plan?${qs.toString()}`, {
    method: 'GET',
    auth: true,
  });
}

/** 新增一条开发计划 */
export function createDevPlanEntry(
  payload: CreateDevPlanPayload,
): Promise<DevPlanEntryDTO> {
  return apiRequest<DevPlanEntryDTO>('/api/v1/dev-plan', {
    method: 'POST',
    auth: true,
    body: payload,
  });
}

/** 更新指定开发计划 */
export function updateDevPlanEntry(
  id: string,
  payload: UpdateDevPlanPayload,
): Promise<DevPlanEntryDTO> {
  return apiRequest<DevPlanEntryDTO>(
    `/api/v1/dev-plan/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      auth: true,
      body: payload,
    },
  );
}

/** 快速切换指定开发计划的完成状态 */
export function toggleDevPlanStatus(
  id: string,
  isCompleted: boolean,
): Promise<DevPlanEntryDTO> {
  return apiRequest<DevPlanEntryDTO>(
    `/api/v1/dev-plan/${encodeURIComponent(id)}/status`,
    {
      method: 'PATCH',
      auth: true,
      body: { isCompleted },
    },
  );
}

/** 删除指定开发计划 */
export function deleteDevPlanEntry(id: string): Promise<void> {
  return apiRequest<void>(`/api/v1/dev-plan/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    auth: true,
  });
}
