/**
 * 日记模块常量与类型定义
 * 底层数据复用通用数据字典（family_id 为 NULL，分类名固定为「日记」）。
 */

/** 日记在数据字典中的固定分类名称 */
export const DIARY_CATEGORY_NAME = '日记';

/** 日记菜单模块编码 */
export const DIARY_MODULE_CODE = 'diary';

/** 单条日记响应体 */
export interface DiaryEntryResponse {
  /** 字典项主键 ID */
  id: string;
  /** 日记所属日期（YYYY-MM-DD） */
  date: string;
  /** 日记标题（对应字典项 remark 字段，可选） */
  title: string;
  /** 日记正文内容（对应字典项 value 字段） */
  content: string;
  /** 创建时间（ISO 8601 UTC 字符串） */
  createdAt: string;
  /** 最后更新时间（ISO 8601 UTC 字符串） */
  updatedAt: string;
}

/** 按月查询日记列表响应体 */
export interface DiaryMonthListResponse {
  /** 查询月份（YYYY-MM） */
  month: string;
  /** 当月日记条目列表（按日期升序） */
  items: DiaryEntryResponse[];
}
