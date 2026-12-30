/**
 * 密码本模块常量与类型定义
 * 底层数据复用通用数据字典（family_id 为 NULL，分类名固定为「密码本」）。
 */

/** 密码本在数据字典中的固定分类名称 */
export const PASSWORD_BOOK_CATEGORY_NAME = '密码本';

/** 密码本菜单模块编码 */
export const PASSWORD_BOOK_MODULE_CODE = 'password_book';

/** 存储在字典项 value 字段中的 JSON 载荷结构 */
export interface PasswordBookPayload {
  /** 登录账号 */
  account: string;
  /** 登录密码 */
  password: string;
  /** 登录地址（可选，空字符串表示未填写） */
  loginUrl: string;
  /** 备注信息（可选，空字符串表示未填写） */
  remark: string;
}

/** 单条密码本记录响应体 */
export interface PasswordBookEntryResponse {
  /** 字典项主键 ID */
  id: string;
  /** 名称（如站点或应用名，对应字典项 remark 字段） */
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

/** 密码本列表查询响应体 */
export interface PasswordBookListResponse {
  /** 当前页的密码条目列表（按更新时间降序） */
  items: PasswordBookEntryResponse[];
  /** 匹配到的总条数 */
  total: number;
  /** 当前页码（从 1 开始） */
  page: number;
  /** 每页条数 */
  pageSize: number;
  /** 总页数 */
  totalPages: number;
}
