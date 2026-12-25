// ============================================================================
// 个人日记模块 API 封装（对应后端 /api/v1/diaries，无需传入家庭 ID）
// ============================================================================

import { apiRequest } from './client';

/** 单条日记条目 */
export interface DiaryEntryDTO {
  /** 字典项主键 ID */
  id: string;
  /** 日记所属日期（YYYY-MM-DD） */
  date: string;
  /** 日记标题（可选） */
  title: string;
  /** 日记正文内容 */
  content: string;
  /** 创建时间（ISO 8601 UTC 字符串） */
  createdAt: string;
  /** 最后更新时间（ISO 8601 UTC 字符串） */
  updatedAt: string;
}

/** 按月查询日记响应 */
export interface DiaryMonthListResponse {
  /** 查询月份（YYYY-MM） */
  month: string;
  /** 当月日记列表 */
  items: DiaryEntryDTO[];
}

/** 新增日记请求载荷 */
export interface CreateDiaryPayload {
  /** 日记日期（YYYY-MM-DD） */
  date: string;
  /** 日记标题（可选） */
  title?: string;
  /** 日记正文内容 */
  content: string;
}

/** 更新日记请求载荷 */
export interface UpdateDiaryPayload {
  /** 日记标题（可选） */
  title?: string;
  /** 日记正文内容（可选） */
  content?: string;
}

/** 按月查询当前登录用户的日记列表 */
export function fetchDiariesByMonth(month: string): Promise<DiaryMonthListResponse> {
  const qs = new URLSearchParams({ month }).toString();
  return apiRequest<DiaryMonthListResponse>(`/api/v1/diaries?${qs}`, {
    method: 'GET',
    auth: true,
  });
}

/** 新增一条日记 */
export function createDiary(payload: CreateDiaryPayload): Promise<DiaryEntryDTO> {
  return apiRequest<DiaryEntryDTO>('/api/v1/diaries', {
    method: 'POST',
    auth: true,
    body: payload,
  });
}

/** 更新指定日记 */
export function updateDiary(id: string, payload: UpdateDiaryPayload): Promise<DiaryEntryDTO> {
  return apiRequest<DiaryEntryDTO>(`/api/v1/diaries/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    auth: true,
    body: payload,
  });
}

/** 删除指定日记 */
export function deleteDiary(id: string): Promise<void> {
  return apiRequest<void>(`/api/v1/diaries/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    auth: true,
  });
}
