import { z } from 'zod';
import {
  USER_ROLES,
  USER_STATUSES,
} from '../common/types/domain.types.js';
import { cursorQuerySchema } from '../common/schemas/pagination.schema.js';

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Username must be at least 3 characters')
  .max(64, 'Username must be at most 64 characters')
  .regex(
    /^[a-z0-9._-]+$/,
    'Username may only contain lowercase letters, numbers, dots, underscores, and hyphens',
  );

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

export const updateProfileSchema = z
  .object({
    nickname: z.string().trim().min(1).max(64),
    avatar: z.string().trim().max(512).nullable(),
    email: z.email().trim().toLowerCase().max(255).nullable(),
    phone: z
      .string()
      .trim()
      .regex(/^[+\d\s-]{6,32}$/, 'Invalid phone number format')
      .nullable(),
  })
  .partial();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const changePasswordSchema = z.object({
  oldPassword: z.string().min(1),
  newPassword: passwordSchema,
});

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const preferenceKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(
    /^[a-zA-Z0-9._:-]+$/,
    'Preference key may only contain letters, numbers, dots, underscores, colons, and hyphens',
  );

export const upsertPreferenceSchema = z.object({
  value: z.unknown(),
});

export type UpsertPreferenceInput = z.infer<typeof upsertPreferenceSchema>;

export const listUsersQuerySchema = cursorQuerySchema.extend({
  status: z.enum(USER_STATUSES).optional(),
  role: z.enum(USER_ROLES).optional(),
  search: z.string().trim().max(64).optional(),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export const adminCreateUserSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
  nickname: z.string().trim().min(1).max(64).optional(),
  avatar: z.string().trim().max(512).nullable().optional(),
  email: z.email().trim().toLowerCase().max(255).nullable().optional(),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d\s-]{6,32}$/, 'Invalid phone number format')
    .nullable()
    .optional(),
  role: z.enum(USER_ROLES).default('user'),
  status: z.enum(USER_STATUSES).default('active'),
  /** 可选：新建人员绑定的业务角色 ID 列表（未传时自动绑定当前默认角色） */
  roleIds: z.array(z.uuid()).optional(),
});

export type AdminCreateUserInput = z.infer<typeof adminCreateUserSchema>;

export const adminUpdateUserSchema = z
  .object({
    nickname: z.string().trim().min(1).max(64),
    avatar: z.string().trim().max(512).nullable(),
    email: z.email().trim().toLowerCase().max(255).nullable(),
    phone: z
      .string()
      .trim()
      .regex(/^[+\d\s-]{6,32}$/, 'Invalid phone number format')
      .nullable(),
    role: z.enum(USER_ROLES),
    status: z.enum(USER_STATUSES),
    /** 可选：覆盖更新该人员的业务角色 ID 列表（超级管理员账号不可通过接口修改角色） */
    roleIds: z.array(z.uuid()),
  })
  .partial();

export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;

export const adminResetPasswordSchema = z.object({
  newPassword: passwordSchema,
});

export type AdminResetPasswordInput = z.infer<typeof adminResetPasswordSchema>;
