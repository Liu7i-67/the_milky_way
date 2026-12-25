import { z } from 'zod';

/** 校验 YYYY-MM 格式月份（如 2026-12） */
const monthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;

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

/**
 * 按月查询日记参数 Schema
 */
export const listDiariesQuerySchema = z.object({
  /** 目标月份（YYYY-MM），不传时默认取当前月份 */
  month: z.string().trim().regex(monthRegex, '月份格式必须为 YYYY-MM').optional(),
});

/**
 * 新增日记请求体 Schema
 */
export const createDiarySchema = z.object({
  /** 日记日期（YYYY-MM-DD） */
  date: z
    .string()
    .trim()
    .refine(isValidCalendarDate, '日期格式必须为有效的 YYYY-MM-DD'),
  /** 日记标题（可选，最大 200 字符） */
  title: z.string().trim().max(200).default(''),
  /** 日记正文内容（必填，最大 50000 字符） */
  content: z.string().trim().min(1, '日记内容不能为空').max(50000),
});

/**
 * 更新日记请求体 Schema
 */
export const updateDiarySchema = z
  .object({
    /** 日记标题（可选，最大 200 字符） */
    title: z.string().trim().max(200).optional(),
    /** 日记正文内容（可选，非空，最大 50000 字符） */
    content: z.string().trim().min(1, '日记内容不能为空').max(50000).optional(),
  })
  .refine(
    (value) => value.title !== undefined || value.content !== undefined,
    { message: '至少提供一个待修改字段' },
  );

export type ListDiariesQuery = z.infer<typeof listDiariesQuerySchema>;
export type CreateDiaryInput = z.infer<typeof createDiarySchema>;
export type UpdateDiaryInput = z.infer<typeof updateDiarySchema>;
