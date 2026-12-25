// ============================================================================
// 通用数据字典模块纯函数辅助工具（不依赖 dayjs 等外部日期库）
// ============================================================================

import type { DataDictScope, ListDataDictItemsQuery } from '@/types/management';

/** 数据字典筛选栏草稿状态 */
export interface DataDictFilterDraft {
  /** 作用域筛选 */
  scope: DataDictScope;
  /** 所属家庭 ID（scope 为 global 时无效） */
  familyId?: string;
  /** 所属分类 ID */
  categoryId?: string;
  /** 分类名称 */
  categoryName: string;
  /** 启用状态筛选：all 全部 / enabled 启用 / disabled 停用 */
  status: 'all' | 'enabled' | 'disabled';
  /** 标题模糊关键字 */
  title: string;
  /** 参数值模糊关键字 */
  value: string;
  /** 备注模糊关键字 */
  remark: string;
  /** 创建人用户 ID */
  createdBy?: string;
  /** 最后编辑人用户 ID */
  updatedBy?: string;
  /** 创建时间起（ISO 字符串或 datetime-local 字符串） */
  createdFrom: string;
  /** 创建时间止（ISO 字符串或 datetime-local 字符串） */
  createdTo: string;
  /** 更新时间起（ISO 字符串或 datetime-local 字符串） */
  updatedFrom: string;
  /** 更新时间止（ISO 字符串或 datetime-local 字符串） */
  updatedTo: string;
}

/** 筛选栏默认空草稿 */
export const DEFAULT_FILTER_DRAFT: DataDictFilterDraft = {
  scope: 'all',
  familyId: undefined,
  categoryId: undefined,
  categoryName: '',
  status: 'all',
  title: '',
  value: '',
  remark: '',
  createdBy: undefined,
  updatedBy: undefined,
  createdFrom: '',
  createdTo: '',
  updatedFrom: '',
  updatedTo: '',
};

/** 两位补零 */
function pad2(num: number): string {
  return String(num).padStart(2, '0');
}

/**
 * 将 ISO 时间字符串格式化为本地可读时间 `YYYY-MM-DD HH:mm`
 * 空值或非法时间统一返回 `'—'`
 */
export function formatDateTime(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  const hh = pad2(date.getHours());
  const mm = pad2(date.getMinutes());
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

/** 获取字典项作用域展示文本 */
export function getScopeLabel(familyId: string | null): string {
  return familyId ? '家庭私有' : '系统全局';
}

/** 将输入时间字符串解析并转换为标准 ISO 8601 UTC 字符串 */
function parseToIso(raw: string): { iso?: string; timestamp?: number; invalid?: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  const date = new Date(trimmed);
  const ts = date.getTime();
  if (Number.isNaN(ts)) {
    return { invalid: true };
  }
  return { iso: date.toISOString(), timestamp: ts };
}

/**
 * 将筛选草稿与分页选项规范化为后端查询参数
 * - `scope === 'global'` 时自动清空 `familyId`
 * - 自动对字符串参数执行 `trim()`
 * - 校验创建时间与更新时间的起止顺序
 */
export function buildItemsQueryFromDraft(
  draft: DataDictFilterDraft,
  opts: { paginated: boolean; page: number; pageSize: number }
): { query?: ListDataDictItemsQuery; error?: string } {
  const createdFrom = parseToIso(draft.createdFrom);
  const createdTo = parseToIso(draft.createdTo);
  if (createdFrom.invalid || createdTo.invalid) {
    return { error: '创建时间格式无效，请重新选择' };
  }
  if (
    createdFrom.timestamp !== undefined &&
    createdTo.timestamp !== undefined &&
    createdFrom.timestamp > createdTo.timestamp
  ) {
    return { error: '创建开始时间不能晚于结束时间' };
  }

  const updatedFrom = parseToIso(draft.updatedFrom);
  const updatedTo = parseToIso(draft.updatedTo);
  if (updatedFrom.invalid || updatedTo.invalid) {
    return { error: '更新时间格式无效，请重新选择' };
  }
  if (
    updatedFrom.timestamp !== undefined &&
    updatedTo.timestamp !== undefined &&
    updatedFrom.timestamp > updatedTo.timestamp
  ) {
    return { error: '更新开始时间不能晚于结束时间' };
  }

  const query: ListDataDictItemsQuery = {
    paginated: opts.paginated,
    page: opts.paginated ? opts.page : 1,
    pageSize: opts.pageSize,
    scope: draft.scope,
  };

  // scope 为 global 时不传递 familyId，避免触发后端参数冲突校验
  if (draft.scope !== 'global') {
    const familyId = draft.familyId?.trim();
    if (familyId) {
      query.familyId = familyId;
    }
  }

  const categoryId = draft.categoryId?.trim();
  if (categoryId) {
    query.categoryId = categoryId;
  }

  const categoryName = draft.categoryName.trim();
  if (categoryName) {
    query.categoryName = categoryName;
  }

  if (draft.status === 'enabled') {
    query.isEnabled = true;
  } else if (draft.status === 'disabled') {
    query.isEnabled = false;
  }

  const title = draft.title.trim();
  if (title) {
    query.title = title;
  }

  const value = draft.value.trim();
  if (value) {
    query.value = value;
  }

  const remark = draft.remark.trim();
  if (remark) {
    query.remark = remark;
  }

  const createdBy = draft.createdBy?.trim();
  if (createdBy) {
    query.createdBy = createdBy;
  }

  const updatedBy = draft.updatedBy?.trim();
  if (updatedBy) {
    query.updatedBy = updatedBy;
  }

  if (createdFrom.iso) {
    query.createdFrom = createdFrom.iso;
  }
  if (createdTo.iso) {
    query.createdTo = createdTo.iso;
  }
  if (updatedFrom.iso) {
    query.updatedFrom = updatedFrom.iso;
  }
  if (updatedTo.iso) {
    query.updatedTo = updatedTo.iso;
  }

  return { query };
}
