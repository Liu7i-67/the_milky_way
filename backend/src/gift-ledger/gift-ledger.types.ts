/**
 * 礼记（人情往来）模块常量与类型定义
 * 底层数据复用通用数据字典表（family_id 必填，按家庭隔离）。
 * 使用两个固定分类：
 * - 「礼记-联系人」：存储家庭联系人档案
 * - 「礼记-往来记录」：存储每笔人情礼金往来明细
 */

/** 礼记联系人在数据字典中的固定分类名称 */
export const GIFT_CONTACT_CATEGORY_NAME = '礼记-联系人';

/** 礼记往来记录在数据字典中的固定分类名称 */
export const GIFT_RECORD_CATEGORY_NAME = '礼记-往来记录';

/** 礼记菜单模块编码 */
export const GIFT_LEDGER_MODULE_CODE = 'gift_ledger';

/** 来往方向枚举：received=收到，given=送出 */
export const GIFT_DIRECTIONS = ['received', 'given'] as const;
export type GiftDirection = (typeof GIFT_DIRECTIONS)[number];

/** 礼记事件类型枚举 */
export const GIFT_EVENTS = [
  'wedding',
  'full_moon',
  'birthday',
  'housewarming',
  'festival',
  'other',
] as const;
export type GiftEvent = (typeof GIFT_EVENTS)[number];

/** 事件类型中文标签映射 */
export const GIFT_EVENT_LABELS: Record<GiftEvent, string> = {
  wedding: '婚礼',
  full_moon: '满月',
  birthday: '生日',
  housewarming: '乔迁',
  festival: '节日',
  other: '其他',
};

/** 存储在数据字典 value 字段中的联系人扩展 JSON 结构 */
export interface GiftContactValuePayload {
  /** 联系人手机号（可选，无则为空字符串） */
  phone: string;
  /** 与家庭关系（可选，无则为空字符串） */
  relation: string;
}

/** 存储在数据字典 value 字段中的往来记录 JSON 结构 */
export interface GiftRecordValuePayload {
  /** 关联联系人字典项 ID（data_dict_items.id） */
  contactId: string;
  /** 往来金额（正数，最多两位小数） */
  amount: number;
  /** 往来日期（YYYY-MM-DD） */
  date: string;
  /** 来往方向：received=收到，given=送出 */
  direction: GiftDirection;
  /** 事件类型 */
  event: GiftEvent;
}

/** 汇总统计信息 */
export interface GiftLedgerSummary {
  /** 累计收到总金额 */
  totalReceived: number;
  /** 累计送出总金额 */
  totalGiven: number;
  /** 净差额（收到 - 送出；正数表示净收到，负数表示净送出） */
  netAmount: number;
  /** 往来记录总数 */
  recordCount: number;
}

/** 联系人列表响应体汇总 */
export interface GiftContactsSummary extends GiftLedgerSummary {
  /** 联系人总数 */
  contactCount: number;
}

/** 联系人响应体 */
export interface GiftContactResponse {
  /** 联系人字典项主键 ID */
  id: string;
  /** 所属家庭 ID */
  familyId: string;
  /** 联系人姓名 */
  name: string;
  /** 手机号（可选） */
  phone: string;
  /** 关系（可选） */
  relation: string;
  /** 备注（可选） */
  remark: string;
  /** 累计收到金额 */
  totalReceived: number;
  /** 累计送出金额 */
  totalGiven: number;
  /** 来往净差额（收到 - 送出） */
  netAmount: number;
  /** 关联往来记录条数 */
  recordCount: number;
  /** 最近一次往来日期（YYYY-MM-DD），无记录时为 null */
  lastRecordDate: string | null;
  /** 创建时间（ISO 8601 UTC 字符串） */
  createdAt: string;
  /** 最后更新时间（ISO 8601 UTC 字符串） */
  updatedAt: string;
}

/** 联系人列表响应体 */
export interface GiftContactListResponse {
  /** 所属家庭 ID */
  familyId: string;
  /** 家庭汇总统计 */
  summary: GiftContactsSummary;
  /** 联系人列表 */
  items: GiftContactResponse[];
}

/** 往来记录响应体 */
export interface GiftRecordResponse {
  /** 记录字典项主键 ID */
  id: string;
  /** 所属家庭 ID */
  familyId: string;
  /** 关联联系人 ID */
  contactId: string;
  /** 关联联系人姓名（联系人被删除等异常时回退为「未知联系人」） */
  contactName: string;
  /** 往来金额（正数，最多两位小数） */
  amount: number;
  /** 往来日期（YYYY-MM-DD） */
  date: string;
  /** 来往方向：received=收到，given=送出 */
  direction: GiftDirection;
  /** 事件类型 */
  event: GiftEvent;
  /** 备注（可选） */
  remark: string;
  /** 创建时间（ISO 8601 UTC 字符串） */
  createdAt: string;
  /** 最后更新时间（ISO 8601 UTC 字符串） */
  updatedAt: string;
}

/** 往来记录列表响应体 */
export interface GiftRecordListResponse {
  /** 所属家庭 ID */
  familyId: string;
  /** 当前筛选结果汇总统计 */
  summary: GiftLedgerSummary;
  /** 往来记录列表（按日期倒序、创建时间倒序） */
  items: GiftRecordResponse[];
}
