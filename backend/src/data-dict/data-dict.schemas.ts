import { z } from 'zod';

/**
 * 不分页查询时的单次最大返回条数上限
 */
export const UNPAGINATED_MAX_LIMIT = 1000;

/**
 * 查询参数布尔值解析 Schema
 * 注意：严禁使用 z.coerce.boolean()，因为 JS 中 Boolean('false') === true
 */
const queryBooleanSchema = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((value) => value === true || value === 'true');

/**
 * 字典作用域查询参数 Schema
 */
const dataDictScopeSchema = z.enum(['global', 'family', 'all']);

/**
 * ISO 8601 日期时间字符串 Schema（支持 UTC Z 及显式时区偏移）
 */
const isoDatetimeSchema = z.iso.datetime({ offset: true });

/**
 * 家庭选项列表查询参数 Schema
 */
export const listFamiliesQuerySchema = z.object({
  /** 家庭名称模糊搜索关键字 */
  keyword: z.string().trim().max(100).optional(),
});

/**
 * 字典分类列表查询参数 Schema
 */
export const listCategoriesQuerySchema = z
  .object({
    /** 所属家庭 ID（与 scope='global' 互斥） */
    familyId: z.uuid().optional(),
    /** 作用域筛选，默认全部 */
    scope: dataDictScopeSchema.default('all'),
    /** 分类名称模糊搜索关键字 */
    keyword: z.string().trim().max(100).optional(),
    /** 是否仅返回至少包含一条启用字典项的分类 */
    onlyEnabled: queryBooleanSchema.default(false),
  })
  .superRefine((value, ctx) => {
    if (value.scope === 'global' && value.familyId) {
      ctx.addIssue({
        code: 'custom',
        path: ['familyId'],
        message: '全局作用域下不能指定家庭 ID',
      });
    }
  });

/**
 * 字典项列表查询参数 Schema
 */
export const listItemsQuerySchema = z
  .object({
    /** 是否启用分页，默认 true */
    paginated: queryBooleanSchema.default(true),
    /** 当前页码（从 1 开始） */
    page: z.coerce.number().int().min(1).default(1),
    /** 每页条数（1 ~ 100） */
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    /** 所属家庭 ID（与 scope='global' 互斥） */
    familyId: z.uuid().optional(),
    /** 作用域筛选，默认全部 */
    scope: dataDictScopeSchema.default('all'),
    /** 分类 ID 精确筛选 */
    categoryId: z.uuid().optional(),
    /** 分类名称精确筛选（去除首尾空格） */
    categoryName: z.string().trim().min(1).max(100).optional(),
    /** 启用状态筛选 */
    isEnabled: queryBooleanSchema.optional(),
    /** 标题模糊搜索关键字 */
    title: z.string().trim().max(200).optional(),
    /** 参数值模糊搜索关键字 */
    value: z.string().max(200).optional(),
    /** 备注模糊搜索关键字 */
    remark: z.string().max(200).optional(),
    /** 创建人用户 ID 筛选 */
    createdBy: z.uuid().optional(),
    /** 最后编辑人用户 ID 筛选 */
    updatedBy: z.uuid().optional(),
    /** 创建时间起点（ISO 8601） */
    createdFrom: isoDatetimeSchema.optional(),
    /** 创建时间终点（ISO 8601） */
    createdTo: isoDatetimeSchema.optional(),
    /** 更新时间起点（ISO 8601） */
    updatedFrom: isoDatetimeSchema.optional(),
    /** 更新时间终点（ISO 8601） */
    updatedTo: isoDatetimeSchema.optional(),
    /** 排序字段，默认 sortOrder */
    sortBy: z.enum(['sortOrder', 'createdAt', 'updatedAt', 'title']).default('sortOrder'),
    /** 排序方向，默认 asc */
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
  })
  .superRefine((value, ctx) => {
    if (value.scope === 'global' && value.familyId) {
      ctx.addIssue({
        code: 'custom',
        path: ['familyId'],
        message: '全局作用域下不能指定家庭 ID',
      });
    }
    if (
      value.createdFrom &&
      value.createdTo &&
      new Date(value.createdFrom).getTime() > new Date(value.createdTo).getTime()
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['createdTo'],
        message: '创建开始时间不能晚于结束时间',
      });
    }
    if (
      value.updatedFrom &&
      value.updatedTo &&
      new Date(value.updatedFrom).getTime() > new Date(value.updatedTo).getTime()
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['updatedTo'],
        message: '更新开始时间不能晚于结束时间',
      });
    }
  });

/**
 * 新建字典项请求体 Schema
 */
export const createItemSchema = z.object({
  /** 所属家庭 ID（null 或省略表示系统全局字典） */
  familyId: z.uuid().nullable().optional(),
  /** 所属分类名称（去除首尾空格；不存在时自动创建） */
  categoryName: z.string().trim().min(1).max(100),
  /** 字典项标题（同分类下唯一） */
  title: z.string().trim().min(1).max(200),
  /** 参数值（纯文本，限制长度防超大文本拖库） */
  value: z.string().max(50000).default(''),
  /** 备注说明（纯文本） */
  remark: z.string().max(10000).default(''),
  /** 排序权重（整数，越小越靠前） */
  sortOrder: z.number().int().min(-999999).max(999999).default(0),
  /** 是否启用，默认 true */
  isEnabled: z.boolean().default(true),
});

/**
 * 编辑字典项请求体 Schema
 * 注意：familyId 禁止修改，因此不包含该字段
 */
export const updateItemSchema = z
  .object({
    /** 目标分类名称（修改时若分类不存在则自动创建，原空分类自动回收） */
    categoryName: z.string().trim().min(1).max(100).optional(),
    /** 字典项标题 */
    title: z.string().trim().min(1).max(200).optional(),
    /** 参数值（纯文本） */
    value: z.string().max(50000).optional(),
    /** 备注说明（纯文本） */
    remark: z.string().max(10000).optional(),
    /** 排序权重 */
    sortOrder: z.number().int().min(-999999).max(999999).optional(),
    /** 是否启用 */
    isEnabled: z.boolean().optional(),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    { message: '至少提供一个待修改字段' },
  );

/**
 * 单独更新字典项启用状态请求体 Schema
 */
export const updateItemStatusSchema = z.object({
  /** 目标启用状态 */
  isEnabled: z.boolean(),
});

export type ListFamiliesQuery = z.infer<typeof listFamiliesQuerySchema>;
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;
export type ListItemsQuery = z.infer<typeof listItemsQuerySchema>;
export type CreateItemInput = z.infer<typeof createItemSchema>;
export type UpdateItemInput = z.infer<typeof updateItemSchema>;
export type UpdateItemStatusInput = z.infer<typeof updateItemStatusSchema>;
