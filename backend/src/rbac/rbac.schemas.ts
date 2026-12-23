import { z } from 'zod';
import { DATA_SCOPES } from '../common/types/domain.types.js';

/** 单条模块权限配置校验 */
export const modulePermissionItemSchema = z.object({
  moduleCode: z.string().trim().min(1).max(64),
  canView: z.boolean().default(true),
  canCreate: z.boolean().default(false),
  canUpdate: z.boolean().default(false),
  canDelete: z.boolean().default(false),
  /** 细粒度操作级权限编码列表（可选，未传时默认空数组） */
  actions: z.array(z.string().trim().min(1).max(64)).default([]),
});

export type ModulePermissionItemInput = z.infer<typeof modulePermissionItemSchema>;

/** 角色编码校验（仅允许小写字母、数字、下划线与中划线） */
export const roleCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, '角色编码至少 2 个字符')
  .max(64, '角色编码最多 64 个字符')
  .regex(/^[a-z0-9_-]+$/, '角色编码仅支持小写字母、数字、下划线和连字符');

/** 创建角色入参校验 */
export const createRoleSchema = z.object({
  code: roleCodeSchema,
  name: z.string().trim().min(1, '请输入角色名称').max(64),
  description: z.string().trim().max(255).nullable().optional(),
  dataScope: z.enum(DATA_SCOPES).default('self'),
  isEnabled: z.boolean().default(true),
  isDefault: z.boolean().default(false),
});

export type CreateRoleInput = z.infer<typeof createRoleSchema>;

/** 更新角色入参校验 */
export const updateRoleSchema = z
  .object({
    name: z.string().trim().min(1, '请输入角色名称').max(64),
    description: z.string().trim().max(255).nullable(),
    dataScope: z.enum(DATA_SCOPES),
    isEnabled: z.boolean(),
    isDefault: z.boolean(),
  })
  .partial();

export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;

/** 批量保存角色权限入参校验 */
export const setRolePermissionsSchema = z.object({
  permissions: z.array(modulePermissionItemSchema),
});

export type SetRolePermissionsInput = z.infer<typeof setRolePermissionsSchema>;

/** 保存指定人员的直授角色、直授权限与直授数据权限 */
export const setUserAccessSchema = z.object({
  roleIds: z.array(z.uuid()).optional(),
  directDataScope: z.enum(DATA_SCOPES).nullable().optional(),
  directPermissions: z.array(modulePermissionItemSchema).optional(),
});

export type SetUserAccessInput = z.infer<typeof setUserAccessSchema>;

/** 记录用户访问功能模块 */
export const recordMenuAccessSchema = z.object({
  moduleCode: z.string().trim().min(1).max(64),
});

export type RecordMenuAccessInput = z.infer<typeof recordMenuAccessSchema>;
