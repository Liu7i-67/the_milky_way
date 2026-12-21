import type { AuthUser } from '../auth/auth.types.js';
import type { IdentityProvider } from '../common/types/domain.types.js';
import type { UserEntity } from '../database/entities/user.entity.js';
import type { UserIdentityEntity } from '../database/entities/user-identity.entity.js';
import type { UserPreferenceEntity } from '../database/entities/user-preference.entity.js';

export interface UserResponse {
  id: string;
  username: string;
  nickname: string;
  avatar: string | null;
  email: string | null;
  phone: string | null;
  role: AuthUser['role'];
  status: AuthUser['status'];
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserIdentityResponse {
  provider: IdentityProvider;
  unionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferenceResponse {
  key: string;
  value: unknown;
  updatedAt: string;
}

export function toAuthUser(entity: UserEntity): AuthUser {
  return {
    id: entity.id,
    username: entity.username,
    nickname: entity.nickname,
    avatar: entity.avatar,
    email: entity.email,
    phone: entity.phone,
    role: entity.role,
    status: entity.status,
    lastLoginAt: entity.lastLoginAt,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
  };
}

export function toUserResponse(user: AuthUser | UserEntity): UserResponse {
  return {
    id: user.id,
    username: user.username,
    nickname: user.nickname,
    avatar: user.avatar,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export function toUserIdentityResponse(
  identity: UserIdentityEntity,
): UserIdentityResponse {
  return {
    provider: identity.provider,
    unionId: identity.unionId,
    createdAt: identity.createdAt.toISOString(),
    updatedAt: identity.updatedAt.toISOString(),
  };
}

export function toUserPreferenceResponse(
  pref: UserPreferenceEntity,
): UserPreferenceResponse {
  return {
    key: pref.key,
    value: pref.value,
    updatedAt: pref.updatedAt.toISOString(),
  };
}
