// ============================================================================
// 通用数据字典模块 API 封装（对应后端 /api/v1/data-dict）
// ============================================================================

import type {
  CreateDataDictItemPayload,
  DataDictCategoryDTO,
  DataDictFamilyOption,
  DataDictItemDTO,
  DataDictItemListResponse,
  ListDataDictCategoriesQuery,
  ListDataDictItemsQuery,
  UpdateDataDictItemPayload,
} from '@/types/management';
import { apiRequest } from './client';

/** 若字符串去空格后非空，则写入 URLSearchParams */
function appendTrimmedParam(params: URLSearchParams, key: string, value?: string): void {
  if (value === undefined) return;
  const trimmed = value.trim();
  if (trimmed !== '') {
    params.set(key, trimmed);
  }
}

/** 仅在布尔值已定义时，显式序列化为 'true' 或 'false' 写入查询参数 */
function appendBooleanParam(params: URLSearchParams, key: string, value?: boolean): void {
  if (value !== undefined) {
    params.set(key, value ? 'true' : 'false');
  }
}

/** 查询全库家庭下拉选项（含已停用家庭标记，供数据字典筛选与创建使用） */
export function fetchDataDictFamilies(
  keyword?: string
): Promise<{ items: DataDictFamilyOption[] }> {
  const params = new URLSearchParams();
  appendTrimmedParam(params, 'keyword', keyword);
  const qs = params.toString();
  return apiRequest<{ items: DataDictFamilyOption[] }>(
    qs ? `/api/v1/data-dict/families?${qs}` : '/api/v1/data-dict/families',
    { method: 'GET', auth: true }
  );
}

/** 查询数据字典分类列表（只读，含各分类下的字典项统计） */
export function fetchDataDictCategories(
  query?: ListDataDictCategoriesQuery
): Promise<{ items: DataDictCategoryDTO[] }> {
  const params = new URLSearchParams();
  if (query) {
    appendTrimmedParam(params, 'familyId', query.familyId);
    if (query.scope !== undefined) {
      params.set('scope', query.scope);
    }
    appendTrimmedParam(params, 'keyword', query.keyword);
    appendBooleanParam(params, 'onlyEnabled', query.onlyEnabled);
  }
  const qs = params.toString();
  return apiRequest<{ items: DataDictCategoryDTO[] }>(
    qs ? `/api/v1/data-dict/categories?${qs}` : '/api/v1/data-dict/categories',
    { method: 'GET', auth: true }
  );
}

/** 多条件查询数据字典项列表（支持分页与不分页模式） */
export function fetchDataDictItems(
  query?: ListDataDictItemsQuery
): Promise<DataDictItemListResponse> {
  const params = new URLSearchParams();
  if (query) {
    appendBooleanParam(params, 'paginated', query.paginated);
    if (query.page !== undefined) {
      params.set('page', String(query.page));
    }
    if (query.pageSize !== undefined) {
      params.set('pageSize', String(query.pageSize));
    }
    appendTrimmedParam(params, 'familyId', query.familyId);
    if (query.scope !== undefined) {
      params.set('scope', query.scope);
    }
    appendTrimmedParam(params, 'categoryId', query.categoryId);
    appendTrimmedParam(params, 'categoryName', query.categoryName);
    appendBooleanParam(params, 'isEnabled', query.isEnabled);
    appendTrimmedParam(params, 'title', query.title);
    appendTrimmedParam(params, 'value', query.value);
    appendTrimmedParam(params, 'remark', query.remark);
    appendTrimmedParam(params, 'createdBy', query.createdBy);
    appendTrimmedParam(params, 'updatedBy', query.updatedBy);
    appendTrimmedParam(params, 'createdFrom', query.createdFrom);
    appendTrimmedParam(params, 'createdTo', query.createdTo);
    appendTrimmedParam(params, 'updatedFrom', query.updatedFrom);
    appendTrimmedParam(params, 'updatedTo', query.updatedTo);
    if (query.sortBy !== undefined) {
      params.set('sortBy', query.sortBy);
    }
    if (query.sortOrder !== undefined) {
      params.set('sortOrder', query.sortOrder);
    }
  }
  const qs = params.toString();
  return apiRequest<DataDictItemListResponse>(
    qs ? `/api/v1/data-dict/items?${qs}` : '/api/v1/data-dict/items',
    { method: 'GET', auth: true }
  );
}

/** 按 ID 获取单条数据字典项详情 */
export function fetchDataDictItem(id: string): Promise<DataDictItemDTO> {
  return apiRequest<DataDictItemDTO>(`/api/v1/data-dict/items/${encodeURIComponent(id)}`, {
    method: 'GET',
    auth: true,
  });
}

/** 新建数据字典项（分类不存在时由后端事务自动创建） */
export function createDataDictItem(payload: CreateDataDictItemPayload): Promise<DataDictItemDTO> {
  return apiRequest<DataDictItemDTO>('/api/v1/data-dict/items', {
    method: 'POST',
    auth: true,
    body: payload,
  });
}

/** 编辑数据字典项（切换分类时自动创建新分类并回收空旧分类） */
export function updateDataDictItem(
  id: string,
  payload: UpdateDataDictItemPayload
): Promise<DataDictItemDTO> {
  return apiRequest<DataDictItemDTO>(`/api/v1/data-dict/items/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    auth: true,
    body: payload,
  });
}

/** 切换数据字典项启用/停用状态 */
export function updateDataDictItemStatus(id: string, isEnabled: boolean): Promise<DataDictItemDTO> {
  return apiRequest<DataDictItemDTO>(`/api/v1/data-dict/items/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    auth: true,
    body: { isEnabled },
  });
}

/** 删除数据字典项（若所属分类无剩余数据则由后端事务自动回收） */
export function deleteDataDictItem(id: string): Promise<void> {
  return apiRequest<void>(`/api/v1/data-dict/items/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    auth: true,
  });
}
