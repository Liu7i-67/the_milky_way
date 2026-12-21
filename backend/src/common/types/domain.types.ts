export const USER_ROLES = ['user', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ['active', 'disabled'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const FAMILY_ROLES = ['owner', 'admin', 'member', 'guest'] as const;
export type FamilyRole = (typeof FAMILY_ROLES)[number];

export const FAMILY_INVITE_ROLES = ['admin', 'member', 'guest'] as const;
export type FamilyInviteRole = (typeof FAMILY_INVITE_ROLES)[number];

export const IDENTITY_PROVIDERS = [
  'wechat_miniapp',
  'wechat_app',
  'apple',
  'github',
] as const;
export type IdentityProvider = (typeof IDENTITY_PROVIDERS)[number];

export const FAMILY_ROLE_RANK: Record<FamilyRole, number> = {
  owner: 40,
  admin: 30,
  member: 20,
  guest: 10,
};
