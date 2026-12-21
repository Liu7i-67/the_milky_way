import { z } from 'zod';
import { IDENTITY_PROVIDERS } from '../common/types/domain.types.js';
import { passwordSchema, usernameSchema } from '../users/users.schemas.js';

export const registerSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
  nickname: z.string().trim().min(1).max(64).optional(),
  email: z.email().trim().toLowerCase().max(255).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d\s-]{6,32}$/, 'Invalid phone number format')
    .optional(),
  initialFamilyName: z.string().trim().min(1).max(100).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1),
  password: z.string().min(1),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const refreshTokenSchema = z.object({
  refreshToken: z.string().trim().min(1),
});

export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;

export const wechatCodeSchema = z.object({
  code: z.string().trim().min(1).max(256),
});

export type WechatCodeInput = z.infer<typeof wechatCodeSchema>;

export const wechatLoginAndBindSchema = z.object({
  username: z.string().trim().toLowerCase().min(1),
  password: z.string().min(1),
  code: z.string().trim().min(1).max(256),
});

export type WechatLoginAndBindInput = z.infer<typeof wechatLoginAndBindSchema>;

export const identityProviderParamSchema = z.enum(IDENTITY_PROVIDERS);
