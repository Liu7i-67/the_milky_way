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
import { MenuModuleEntity } from './menu-module.entity.js';
import { RoleEntity } from './role.entity.js';
import { UserRoleEntity } from './user-role.entity.js';
import { RolePermissionEntity } from './role-permission.entity.js';
import { UserPermissionEntity } from './user-permission.entity.js';
import { UserDataScopeEntity } from './user-data-scope.entity.js';
import { UserMenuAccessEntity } from './user-menu-access.entity.js';
import { DataDictCategoryEntity } from './data-dict-category.entity.js';
import { DataDictItemEntity } from './data-dict-item.entity.js';
import { GalleryImageEntity } from './gallery-image.entity.js';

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
  MenuModuleEntity,
  RoleEntity,
  UserRoleEntity,
  RolePermissionEntity,
  UserPermissionEntity,
  UserDataScopeEntity,
  UserMenuAccessEntity,
  DataDictCategoryEntity,
  DataDictItemEntity,
  GalleryImageEntity,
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
  MenuModuleEntity,
  RoleEntity,
  UserRoleEntity,
  RolePermissionEntity,
  UserPermissionEntity,
  UserDataScopeEntity,
  UserMenuAccessEntity,
  DataDictCategoryEntity,
  DataDictItemEntity,
  GalleryImageEntity,
];
