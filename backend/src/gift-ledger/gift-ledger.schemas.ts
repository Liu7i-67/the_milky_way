import { z } from 'zod';
import { uuidSchema } from '../common/schemas/pagination.schema.js';
import { GIFT_DIRECTIONS, GIFT_EVENTS } from './gift-ledger.types.js';

/** 校验 YYYY-MM-DD 格式日期，并确保为真实有效的公历日期 */
const dateRegex = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function isValidCalendarDate(dateStr: string): boolean {
  if (!dateRegex.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/** 校验并规范化金额：必须为大于 0 且不超过 99999999.99、最多两位小数的有限数字 */
const amountSchema = z.coerce
  .number()
  .finite('金额必须是有效数字')
  .positive('金额必须大于 0')
  .max(99999999.99, '金额不能超过 99999999.99')
  .refine(
    (val) => Math.abs(Math.round(val * 100) - val * 100) < 1e-6,
    '金额最多保留两位小数',
  );

/**
 * 仅包含必填 familyId 的查询参数 Schema
 */
export const familyIdQuerySchema = z.object({
  /** 所属家庭 ID（必填） */
  familyId: uuidSchema,
});

/**
 * 查询联系人列表参数 Schema
 */
export const listContactsQuerySchema = z.object({
  /** 所属家庭 ID（必填） */
  familyId: uuidSchema,
  /** 搜索关键词（匹配姓名、手机号、关系、备注） */
  keyword: z.string().trim().max(100).optional(),
});

/**
 * 新建联系人请求体 Schema
 */
export const createContactSchema = z.object({
  /** 所属家庭 ID（必填） */
  familyId: uuidSchema,
  /** 联系人姓名（必填，1~100 字符） */
  name: z
    .string()
    .trim()
    .min(1, '联系人姓名不能为空')
    .max(100, '联系人姓名最多 100 个字符'),
  /** 手机号（可选，最多 32 字符） */
  phone: z.string().trim().max(32, '手机号最多 32 个字符').default(''),
  /** 关系（可选，最多 64 字符） */
  relation: z.string().trim().max(64, '关系最多 64 个字符').default(''),
  /** 备注（可选，最多 500 字符） */
  remark: z.string().trim().max(500, '备注最多 500 个字符').default(''),
});

/**
 * 更新联系人请求体 Schema
 */
export const updateContactSchema = z
  .object({
    /** 所属家庭 ID（必填） */
    familyId: uuidSchema,
    /** 联系人姓名（可选，非空） */
    name: z
      .string()
      .trim()
      .min(1, '联系人姓名不能为空')
      .max(100, '联系人姓名最多 100 个字符')
      .optional(),
    /** 手机号（可选） */
    phone: z.string().trim().max(32, '手机号最多 32 个字符').optional(),
    /** 关系（可选） */
    relation: z.string().trim().max(64, '关系最多 64 个字符').optional(),
    /** 备注（可选） */
    remark: z.string().trim().max(500, '备注最多 500 个字符').optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.phone !== undefined ||
      value.relation !== undefined ||
      value.remark !== undefined,
    { message: '至少提供一个待修改字段' },
  );

/**
 * 查询往来记录列表参数 Schema
 */
export const listRecordsQuerySchema = z.object({
  /** 所属家庭 ID（必填） */
  familyId: uuidSchema,
  /** 按联系人 ID 筛选（可选） */
  contactId: uuidSchema.optional(),
  /** 按来往方向筛选（可选） */
  direction: z.enum(GIFT_DIRECTIONS).optional(),
  /** 按事件类型筛选（可选） */
  event: z.enum(GIFT_EVENTS).optional(),
  /** 开始日期（YYYY-MM-DD，可选） */
  startDate: z
    .string()
    .trim()
    .refine(isValidCalendarDate, '开始日期格式必须为有效的 YYYY-MM-DD')
    .optional(),
  /** 结束日期（YYYY-MM-DD，可选） */
  endDate: z
    .string()
    .trim()
    .refine(isValidCalendarDate, '结束日期格式必须为有效的 YYYY-MM-DD')
    .optional(),
  /** 关键词搜索（匹配联系人姓名或备注） */
  keyword: z.string().trim().max(100).optional(),
});

/**
 * 新增往来记录请求体 Schema
 */
export const createRecordSchema = z.object({
  /** 所属家庭 ID（必填） */
  familyId: uuidSchema,
  /** 关联联系人 ID（必填） */
  contactId: uuidSchema,
  /** 往来金额（必填，大于 0，最多两位小数） */
  amount: amountSchema,
  /** 往来日期（必填，YYYY-MM-DD） */
  date: z
    .string()
    .trim()
    .refine(isValidCalendarDate, '日期格式必须为有效的 YYYY-MM-DD'),
  /** 来往方向（必填：received=收到，given=送出） */
  direction: z.enum(GIFT_DIRECTIONS),
  /** 事件类型（必填） */
  event: z.enum(GIFT_EVENTS),
  /** 备注（可选，最多 500 字符） */
  remark: z.string().trim().max(500, '备注最多 500 个字符').default(''),
});

/**
 * 编辑往来记录请求体 Schema
 */
export const updateRecordSchema = z
  .object({
    /** 所属家庭 ID（必填） */
    familyId: uuidSchema,
    /** 关联联系人 ID（可选） */
    contactId: uuidSchema.optional(),
    /** 往来金额（可选） */
    amount: amountSchema.optional(),
    /** 往来日期（可选） */
    date: z
      .string()
      .trim()
      .refine(isValidCalendarDate, '日期格式必须为有效的 YYYY-MM-DD')
      .optional(),
    /** 来往方向（可选） */
    direction: z.enum(GIFT_DIRECTIONS).optional(),
    /** 事件类型（可选） */
    event: z.enum(GIFT_EVENTS).optional(),
    /** 备注（可选） */
    remark: z.string().trim().max(500, '备注最多 500 个字符').optional(),
  })
  .refine(
    (value) =>
      value.contactId !== undefined ||
      value.amount !== undefined ||
      value.date !== undefined ||
      value.direction !== undefined ||
      value.event !== undefined ||
      value.remark !== undefined,
    { message: '至少提供一个待修改字段' },
  );

export type FamilyIdQuery = z.infer<typeof familyIdQuerySchema>;
export type ListContactsQuery = z.infer<typeof listContactsQuerySchema>;
export type CreateContactInput = z.infer<typeof createContactSchema>;
export type UpdateContactInput = z.infer<typeof updateContactSchema>;
export type ListRecordsQuery = z.infer<typeof listRecordsQuerySchema>;
export type CreateRecordInput = z.infer<typeof createRecordSchema>;
export type UpdateRecordInput = z.infer<typeof updateRecordSchema>;
