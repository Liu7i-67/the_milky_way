import type {
  FamilyInviteRole,
  FamilyRole,
} from '../common/types/domain.types.js';
import type { FamilyEntity } from '../database/entities/family.entity.js';
import type { FamilyInvitationEntity } from '../database/entities/family-invitation.entity.js';
import type { FamilyMemberEntity } from '../database/entities/family-member.entity.js';
import type { FamilySettingEntity } from '../database/entities/family-setting.entity.js';

export interface FamilySummaryResponse {
  id: string;
  name: string;
  avatar: string | null;
  description: string | null;
  myRole: FamilyRole;
  myAlias: string | null;
  memberCount: number;
  lastAccessAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FamilyDetailResponse {
  id: string;
  name: string;
  avatar: string | null;
  description: string | null;
  createdById: string | null;
  isActive: boolean;
  myRole: FamilyRole;
  myAlias: string | null;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface FamilyMemberResponse {
  id: string;
  familyId: string;
  userId: string;
  username: string;
  nickname: string;
  avatar: string | null;
  role: FamilyRole;
  alias: string | null;
  lastAccessAt: string | null;
  joinedAt: string;
}

export interface FamilyInvitationResponse {
  id: string;
  familyId: string;
  code: string;
  role: FamilyInviteRole;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface FamilySettingResponse {
  key: string;
  value: unknown;
  updatedById: string | null;
  updatedAt: string;
}

export function toFamilySummaryResponse(
  family: FamilyEntity,
  membership: FamilyMemberEntity,
  memberCount: number,
): FamilySummaryResponse {
  return {
    id: family.id,
    name: family.name,
    avatar: family.avatar,
    description: family.description,
    myRole: membership.role,
    myAlias: membership.alias,
    memberCount,
    lastAccessAt: membership.lastAccessAt
      ? membership.lastAccessAt.toISOString()
      : null,
    createdAt: family.createdAt.toISOString(),
    updatedAt: family.updatedAt.toISOString(),
  };
}

export function toFamilyDetailResponse(
  family: FamilyEntity,
  membership: FamilyMemberEntity,
  memberCount: number,
): FamilyDetailResponse {
  return {
    id: family.id,
    name: family.name,
    avatar: family.avatar,
    description: family.description,
    createdById: family.createdById,
    isActive: family.isActive,
    myRole: membership.role,
    myAlias: membership.alias,
    memberCount,
    createdAt: family.createdAt.toISOString(),
    updatedAt: family.updatedAt.toISOString(),
  };
}

export function toFamilyMemberResponse(
  member: FamilyMemberEntity,
): FamilyMemberResponse {
  return {
    id: member.id,
    familyId: member.familyId,
    userId: member.userId,
    username: member.user.username,
    nickname: member.user.nickname,
    avatar: member.user.avatar,
    role: member.role,
    alias: member.alias,
    lastAccessAt: member.lastAccessAt
      ? member.lastAccessAt.toISOString()
      : null,
    joinedAt: member.joinedAt.toISOString(),
  };
}

export function toFamilyInvitationResponse(
  inv: FamilyInvitationEntity,
): FamilyInvitationResponse {
  return {
    id: inv.id,
    familyId: inv.familyId,
    code: inv.code,
    role: inv.role,
    maxUses: inv.maxUses,
    usedCount: inv.usedCount,
    expiresAt: inv.expiresAt.toISOString(),
    revokedAt: inv.revokedAt ? inv.revokedAt.toISOString() : null,
    createdAt: inv.createdAt.toISOString(),
  };
}

export function toFamilySettingResponse(
  setting: FamilySettingEntity,
): FamilySettingResponse {
  return {
    key: setting.key,
    value: setting.value,
    updatedById: setting.updatedById,
    updatedAt: setting.updatedAt.toISOString(),
  };
}
