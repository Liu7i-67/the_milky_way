import { z } from 'zod';

/**
 * 查询密码本列表参数 Schema
 */
export const listPasswordBookQuerySchema = z.object({
  /** 关键字搜索（匹配名称、账号、登录地址或备注） */
  keyword: z.string().trim().max(200).optional(),
  /** 当前页码（从 1 开始，默认 1） */
  page: z.coerce.number().int().min(1).default(1),
  /** 每页条数（1 ~ 100，默认 20） */
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/**
 * 新增密码本条目请求体 Schema
 */
export const createPasswordBookSchema = z.object({
  /** 名称（必填，最大 200 字符） */
  name: z.string().trim().min(1, '名称不能为空').max(200, '名称最多 200 个字符'),
  /** 账号（必填，最大 500 字符） */
  account: z.string().trim().min(1, '账号不能为空').max(500, '账号最多 500 个字符'),
  /** 密码（必填，保留首尾空白不做 trim，最大 1000 字符） */
  password: z.string().min(1, '密码不能为空').max(1000, '密码最多 1000 个字符'),
  /** 登录地址（可选，最大 1000 字符） */
  loginUrl: z.string().trim().max(1000, '登录地址最多 1000 个字符').default(''),
  /** 备注（可选，最大 2000 字符） */
  remark: z.string().trim().max(2000, '备注最多 2000 个字符').default(''),
});

/**
 * 更新密码本条目请求体 Schema
 */
export const updatePasswordBookSchema = z
  .object({
    /** 名称（可选，非空，最大 200 字符） */
    name: z.string().trim().min(1, '名称不能为空').max(200, '名称最多 200 个字符').optional(),
    /** 账号（可选，非空，最大 500 字符） */
    account: z.string().trim().min(1, '账号不能为空').max(500, '账号最多 500 个字符').optional(),
    /** 密码（可选，非空，保留首尾空白不做 trim，最大 1000 字符） */
    password: z.string().min(1, '密码不能为空').max(1000, '密码最多 1000 个字符').optional(),
    /** 登录地址（可选，最大 1000 字符） */
    loginUrl: z.string().trim().max(1000, '登录地址最多 1000 个字符').optional(),
    /** 备注（可选，最大 2000 字符） */
    remark: z.string().trim().max(2000, '备注最多 2000 个字符').optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.account !== undefined ||
      value.password !== undefined ||
      value.loginUrl !== undefined ||
      value.remark !== undefined,
    { message: '至少提供一个待修改字段' },
  );

export type ListPasswordBookQuery = z.infer<typeof listPasswordBookQuerySchema>;
export type CreatePasswordBookInput = z.infer<typeof createPasswordBookSchema>;
export type UpdatePasswordBookInput = z.infer<typeof updatePasswordBookSchema>;
