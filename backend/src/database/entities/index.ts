import { BaseEntity } from './base.entity.js';
import { UserEntity } from './user.entity.js';
import { UserIdentityEntity } from './user-identity.entity.js';
import { UserPreferenceEntity } from './user-preference.entity.js';
import {
  AuthRefreshTokenEntity,
  AuthRevokedTokenFamilyEntity,
} from './auth-refresh-token.entity.js';
import { FamilyEntity } from './family.entity.js';
import { FamilyMemberEntity } from './family-member.entity.js';
import { FamilyInvitationEntity } from './family-invitation.entity.js';
import { FamilySettingEntity } from './family-setting.entity.js';

export {
  BaseEntity,
  UserEntity,
  UserIdentityEntity,
  UserPreferenceEntity,
  AuthRefreshTokenEntity,
  AuthRevokedTokenFamilyEntity,
  FamilyEntity,
  FamilyMemberEntity,
  FamilyInvitationEntity,
  FamilySettingEntity,
};

export const ALL_ENTITIES = [
  UserEntity,
  UserIdentityEntity,
  UserPreferenceEntity,
  AuthRefreshTokenEntity,
  AuthRevokedTokenFamilyEntity,
  FamilyEntity,
  FamilyMemberEntity,
  FamilyInvitationEntity,
  FamilySettingEntity,
];
