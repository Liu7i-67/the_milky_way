import { z } from 'zod';

/**
 * 查询开发计划列表参数 Schema
 */
export const listDevPlanQuerySchema = z.object({
  /** 完成状态筛选：pending=未完成（默认）、completed=已完成、all=全部 */
  status: z.enum(['pending', 'completed', 'all']).default('pending'),
  /** 关键字搜索（匹配标题或内容） */
  keyword: z.string().trim().max(200).optional(),
  /** 当前页码（从 1 开始，默认 1） */
  page: z.coerce.number().int().min(1).default(1),
  /** 每页条数（1 ~ 100，默认 20） */
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/**
 * 新增开发计划请求体 Schema
 */
export const createDevPlanSchema = z.object({
  /** 计划标题（可选，默认空字符串，最大 200 字符） */
  title: z.string().trim().max(200, '标题最多 200 个字符').default(''),
  /** 开发计划内容（必填，最大 20000 字符） */
  content: z
    .string()
    .trim()
    .min(1, '开发计划内容不能为空')
    .max(20000, '开发计划内容最多 20000 个字符'),
  /** 是否已完成（可选，默认 false 未完成） */
  isCompleted: z.boolean().default(false),
});

/**
 * 更新开发计划请求体 Schema
 */
export const updateDevPlanSchema = z
  .object({
    /** 计划标题（可选，允许置空，最大 200 字符） */
    title: z.string().trim().max(200, '标题最多 200 个字符').optional(),
    /** 开发计划内容（可选，传入时不可为空，最大 20000 字符） */
    content: z
      .string()
      .trim()
      .min(1, '开发计划内容不能为空')
      .max(20000, '开发计划内容最多 20000 个字符')
      .optional(),
    /** 是否已完成（可选） */
    isCompleted: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.title !== undefined ||
      value.content !== undefined ||
      value.isCompleted !== undefined,
    { message: '至少提供一个待修改字段' },
  );

/**
 * 单独切换开发计划完成状态请求体 Schema
 */
export const toggleDevPlanStatusSchema = z.object({
  /** 是否已完成 */
  isCompleted: z.boolean(),
});

export type ListDevPlanQuery = z.infer<typeof listDevPlanQuerySchema>;
export type CreateDevPlanInput = z.infer<typeof createDevPlanSchema>;
export type UpdateDevPlanInput = z.infer<typeof updateDevPlanSchema>;
export type ToggleDevPlanStatusInput = z.infer<typeof toggleDevPlanStatusSchema>;
