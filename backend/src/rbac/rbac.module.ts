import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MenuModuleEntity } from '../database/entities/menu-module.entity.js';
import { RoleEntity } from '../database/entities/role.entity.js';
import { RolePermissionEntity } from '../database/entities/role-permission.entity.js';
import { UserDataScopeEntity } from '../database/entities/user-data-scope.entity.js';
import { UserEntity } from '../database/entities/user.entity.js';
import { UserMenuAccessEntity } from '../database/entities/user-menu-access.entity.js';
import { UserPermissionEntity } from '../database/entities/user-permission.entity.js';
import { UserRoleEntity } from '../database/entities/user-role.entity.js';
import { MenusController, RbacController } from './rbac.controller.js';
import { RbacService } from './rbac.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MenuModuleEntity,
      RoleEntity,
      UserRoleEntity,
      RolePermissionEntity,
      UserPermissionEntity,
      UserDataScopeEntity,
      UserMenuAccessEntity,
      UserEntity,
    ]),
  ],
  controllers: [RbacController, MenusController],
  providers: [RbacService],
  exports: [RbacService],
})
export class RbacModule {}
