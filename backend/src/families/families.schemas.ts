import { z } from 'zod';
import {
  FAMILY_INVITE_ROLES,
  FAMILY_ROLES,
} from '../common/types/domain.types.js';

export const createFamilySchema = z.object({
  name: z.string().trim().min(1, 'Family name is required').max(100),
  avatar: z.string().trim().max(512).nullable().optional(),
  description: z.string().trim().max(255).nullable().optional(),
});

export type CreateFamilyInput = z.infer<typeof createFamilySchema>;

export const updateFamilySchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    avatar: z.string().trim().max(512).nullable(),
    description: z.string().trim().max(255).nullable(),
  })
  .partial();

export type UpdateFamilyInput = z.infer<typeof updateFamilySchema>;

export const addFamilyMemberSchema = z
  .object({
    userId: z.uuid().optional(),
    username: z.string().trim().toLowerCase().min(1).max(64).optional(),
    role: z.enum(FAMILY_INVITE_ROLES).default('member'),
    alias: z.string().trim().max(64).nullable().optional(),
  })
  .refine((data) => Boolean(data.userId || data.username), {
    message: 'Either userId or username must be provided',
  });

export type AddFamilyMemberInput = z.infer<typeof addFamilyMemberSchema>;

/** 家庭成员添加前的账号存在性校验查询参数 */
export const lookupFamilyMemberQuerySchema = z
  .object({
    userId: z.uuid().optional(),
    username: z.string().trim().toLowerCase().min(1).max(64).optional(),
  })
  .refine((data) => Boolean(data.userId || data.username), {
    message: 'Either userId or username must be provided',
  });

export type LookupFamilyMemberQuery = z.infer<
  typeof lookupFamilyMemberQuerySchema
>;

export const updateFamilyMemberSchema = z
  .object({
    role: z.enum(FAMILY_ROLES),
    alias: z.string().trim().max(64).nullable(),
  })
  .partial();

export type UpdateFamilyMemberInput = z.infer<typeof updateFamilyMemberSchema>;

export const transferOwnershipSchema = z.object({
  newOwnerUserId: z.uuid(),
});

export type TransferOwnershipInput = z.infer<typeof transferOwnershipSchema>;

export const createInvitationSchema = z.object({
  role: z.enum(FAMILY_INVITE_ROLES).default('member'),
  maxUses: z.number().int().min(1).max(1000).nullable().optional(),
  expiresInHours: z.number().int().min(1).max(24 * 30).default(72),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;

export const joinByInvitationSchema = z.object({
  code: z.string().trim().toUpperCase().min(4).max(32),
  alias: z.string().trim().max(64).nullable().optional(),
});

export type JoinByInvitationInput = z.infer<typeof joinByInvitationSchema>;

export const familySettingKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(
    /^[a-zA-Z0-9._:-]+$/,
    'Setting key may only contain letters, numbers, dots, underscores, colons, and hyphens',
  );

export const upsertFamilySettingSchema = z.object({
  value: z.unknown(),
});

export type UpsertFamilySettingInput = z.infer<
  typeof upsertFamilySettingSchema
>;
