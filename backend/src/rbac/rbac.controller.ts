import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticationContext } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { uuidSchema } from '../common/schemas/pagination.schema.js';
import { RbacService } from './rbac.service.js';
import {
  createRoleSchema,
  recordMenuAccessSchema,
  setRolePermissionsSchema,
  setUserAccessSchema,
  updateRoleSchema,
  type CreateRoleInput,
  type RecordMenuAccessInput,
  type SetRolePermissionsInput,
  type SetUserAccessInput,
  type UpdateRoleInput,
} from './rbac.schemas.js';

/**
 * RBAC 角色与权限管理控制器（/api/v1/rbac）
 * 所有写操作均在服务层校验菜单模块权限与数据权限范围（全部 / 我创建的）。
 */
@ApiTags('rbac')
@ApiBearerAuth()
@Controller({ path: 'rbac', version: '1' })
export class RbacController {
  constructor(
    private readonly rbacService: RbacService,
    private readonly authContext: AuthenticationContext,
  ) {}

  /** 获取全部已启用的菜单模块列表（供权限配置界面使用） */
  @Get('modules')
  @Can.Anyone()
  listModules() {
    return this.rbacService.listMenuModules();
  }

  /** 获取当前登录用户的菜单、操作权限、数据权限与最近访问模块 */
  @Get('me/access')
  @Can.Anyone()
  getMyAccess() {
    const user = this.authContext.requireUser();
    return this.rbacService.getUserAccessContext(user);
  }

  // --- 角色管理 ---

  @Get('roles')
  @Can.Anyone()
  listRoles() {
    const actor = this.authContext.requireUser();
    return this.rbacService.listRoles(actor);
  }

  @Post('roles')
  @Can.Anyone()
  createRole(@Body({ schema: createRoleSchema }) body: CreateRoleInput) {
    const actor = this.authContext.requireUser();
    return this.rbacService.createRole(actor, body);
  }

  @Patch('roles/:roleId')
  @Can.Anyone()
  updateRole(
    @Param('roleId', { schema: uuidSchema }) roleId: string,
    @Body({ schema: updateRoleSchema }) body: UpdateRoleInput,
  ) {
    const actor = this.authContext.requireUser();
    return this.rbacService.updateRole(actor, roleId, body);
  }

  @Delete('roles/:roleId')
  @Can.Anyone()
  @HttpCode(204)
  async deleteRole(@Param('roleId', { schema: uuidSchema }) roleId: string) {
    const actor = this.authContext.requireUser();
    await this.rbacService.deleteRole(actor, roleId);
  }

  @Put('roles/:roleId/permissions')
  @Can.Anyone()
  setRolePermissions(
    @Param('roleId', { schema: uuidSchema }) roleId: string,
    @Body({ schema: setRolePermissionsSchema }) body: SetRolePermissionsInput,
  ) {
    const actor = this.authContext.requireUser();
    return this.rbacService.setRolePermissions(actor, roleId, body.permissions);
  }

  // --- 人员权限管理 ---

  @Get('users')
  @Can.Anyone()
  listUsersWithAccess() {
    const actor = this.authContext.requireUser();
    return this.rbacService.listUsersWithAccess(actor);
  }

  @Put('users/:userId/access')
  @Can.Anyone()
  setUserAccess(
    @Param('userId', { schema: uuidSchema }) userId: string,
    @Body({ schema: setUserAccessSchema }) body: SetUserAccessInput,
  ) {
    const actor = this.authContext.requireUser();
    return this.rbacService.setUserAccess(actor, userId, body);
  }
}

/**
 * 菜单与最近访问拓展坞控制器（/api/v1/menus）
 */
@ApiTags('menus')
@ApiBearerAuth()
@Controller({ path: 'menus', version: '1' })
export class MenusController {
  constructor(
    private readonly rbacService: RbacService,
    private readonly authContext: AuthenticationContext,
  ) {}

  /** 查询当前用户最近访问的 3 个功能模块 */
  @Get('recent')
  @Can.Anyone()
  getRecent() {
    const user = this.authContext.requireUser();
    return this.rbacService.getRecentModules(user, 3);
  }

  /** 记录用户访问某个功能模块，并返回更新后的最近 3 个模块 */
  @Post('access')
  @Can.Anyone()
  @HttpCode(200)
  recordAccess(
    @Body({ schema: recordMenuAccessSchema }) body: RecordMenuAccessInput,
  ) {
    const user = this.authContext.requireUser();
    return this.rbacService.recordMenuAccess(user, body.moduleCode);
  }
}
