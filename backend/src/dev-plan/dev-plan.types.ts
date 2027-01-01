/**
 * 开发计划模块常量与类型定义
 * 底层数据复用通用数据字典（family_id 为 NULL，分类名固定为「开发计划」）。
 */

/** 开发计划在数据字典中的固定分类名称 */
export const DEV_PLAN_CATEGORY_NAME = '开发计划';

/** 开发计划菜单模块编码 */
export const DEV_PLAN_MODULE_CODE = 'dev_plan';

/** 开发计划列表完成状态筛选值 */
export type DevPlanStatusFilter = 'pending' | 'completed' | 'all';

/** 存储在字典项 value 字段中的 JSON 载荷结构 */
export interface DevPlanPayload {
  /** 开发计划正文内容 */
  content: string;
}

/** 单条开发计划响应体 */
export interface DevPlanEntryResponse {
  /** 字典项主键 ID */
  id: string;
  /** 计划标题（可选，对应字典项 remark 字段，未填写时为空字符串） */
  title: string;
  /** 开发计划内容（必填） */
  content: string;
  /** 是否已完成（映射自字典项 isEnabled 字段：true 为已完成，false 为未完成） */
  isCompleted: boolean;
  /** 创建时间（ISO 8601 UTC 字符串） */
  createdAt: string;
  /** 最后更新时间（ISO 8601 UTC 字符串） */
  updatedAt: string;
}

/** 开发计划列表查询响应体 */
export interface DevPlanListResponse {
  /** 当前页的开发计划列表（按更新时间降序） */
  items: DevPlanEntryResponse[];
  /** 匹配到的总条数 */
  total: number;
  /** 当前页码（从 1 开始） */
  page: number;
  /** 每页条数 */
  pageSize: number;
  /** 总页数 */
  totalPages: number;
}
