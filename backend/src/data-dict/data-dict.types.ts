/**
 * 数据字典作用域类型：
 * - 'global'：仅系统全局字典（family_id 为 NULL）
 * - 'family'：仅家庭私有字典（family_id 非空）
 * - 'all'：全部作用域
 */
export type DataDictScope = 'global' | 'family' | 'all';

/**
 * 字典项列表排序字段枚举
 */
export type DataDictSortBy = 'sortOrder' | 'createdAt' | 'updatedAt' | 'title';

/**
 * 排序方向枚举
 */
export type DataDictSortOrder = 'asc' | 'desc';

/**
 * 字典项关联操作人简要信息（绝不包含敏感字段）
 */
export interface DataDictUserBrief {
  /** 用户 ID */
  id: string;
  /** 展示名称（优先取昵称 nickname，为空时回退用户名 username） */
  displayName: string;
}

/**
 * 数据字典分类响应体
 */
export interface DataDictCategoryResponse {
  /** 分类 ID */
  id: string;
  /** 所属家庭 ID（null 表示系统全局分类） */
  familyId: string | null;
  /** 分类名称 */
  name: string;
  /** 该分类下的字典项总数 */
  itemCount: number;
  /** 该分类下已启用的字典项数量 */
  enabledItemCount: number;
  /** 创建时间（ISO 8601 UTC 字符串） */
  createdAt: string;
  /** 最后更新时间（ISO 8601 UTC 字符串） */
  updatedAt: string;
}

/**
 * 数据字典项响应体
 */
export interface DataDictItemResponse {
  /** 字典项 ID */
  id: string;
  /** 所属家庭 ID（null 表示系统全局字典项） */
  familyId: string | null;
  /** 所属分类 ID */
  categoryId: string;
  /** 所属分类名称 */
  categoryName: string;
  /** 字典项标题（同分类下唯一） */
  title: string;
  /** 参数值（纯文本） */
  value: string;
  /** 备注说明（纯文本） */
  remark: string;
  /** 排序权重（数值越小越靠前） */
  sortOrder: number;
  /** 是否启用 */
  isEnabled: boolean;
  /** 创建人用户 ID（用户被删除时为 null） */
  createdBy: string | null;
  /** 创建人简要信息 */
  creator: DataDictUserBrief | null;
  /** 最后编辑人用户 ID（用户被删除时为 null） */
  updatedBy: string | null;
  /** 最后编辑人简要信息 */
  updater: DataDictUserBrief | null;
  /** 创建时间（ISO 8601 UTC 字符串） */
  createdAt: string;
  /** 最后更新时间（ISO 8601 UTC 字符串） */
  updatedAt: string;
}

/**
 * 数据字典项列表响应体（兼容分页与不分页两种模式）
 */
export interface DataDictItemListResponse {
  /** 当前返回的字典项列表 */
  items: DataDictItemResponse[];
  /** 符合筛选条件的记录总数 */
  total: number;
  /** 当前页码（不分页模式下为 null） */
  page: number | null;
  /** 每页条数（不分页模式下为 null） */
  pageSize: number | null;
  /** 总页数（不分页模式下为 null） */
  totalPages: number | null;
  /** 不分页模式下是否因超过最大上限而被截断 */
  truncated: boolean;
}

/**
 * 家庭下拉选项响应体（仅用于数据字典筛选与新建）
 */
export interface DataDictFamilyOption {
  /** 家庭 ID */
  id: string;
  /** 家庭名称 */
  name: string;
  /** 家庭是否处于启用状态（false 表示已软停用） */
  isActive: boolean;
}
