import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type { AuthUser } from '../auth/auth.types.js';
import { isUniqueViolation } from '../common/errors/pg-errors.js';
import {
  DATA_SCOPE_RANK,
  SUPER_ADMIN_ROLE_CODE,
  type DataScope,
} from '../common/types/domain.types.js';
import { getModuleActions } from './rbac.constants.js';
import { MenuModuleEntity } from '../database/entities/menu-module.entity.js';
import { RoleEntity } from '../database/entities/role.entity.js';
import { RolePermissionEntity } from '../database/entities/role-permission.entity.js';
import { UserDataScopeEntity } from '../database/entities/user-data-scope.entity.js';
import { UserEntity } from '../database/entities/user.entity.js';
import { UserMenuAccessEntity } from '../database/entities/user-menu-access.entity.js';
import { UserPermissionEntity } from '../database/entities/user-permission.entity.js';
import { UserRoleEntity } from '../database/entities/user-role.entity.js';
import type {
  CreateRoleInput,
  ModulePermissionItemInput,
  SetUserAccessInput,
  UpdateRoleInput,
} from './rbac.schemas.js';
import type {
  EffectiveModulePermission,
  MenuModuleResponse,
  ModulePermissionItemResponse,
  RbacUserSummaryResponse,
  RecentModuleAccessResponse,
  RoleResponse,
  UserAccessContextResponse,
} from './rbac.types.js';

/** 判断某个权限对象在指定动作（基础动作或细粒度操作编码）上是否放行 */
function isActionAllowed(
  perm: EffectiveModulePermission | undefined,
  action: string,
): boolean {
  if (!perm) return false;
  if (action === 'view') {
    return perm.canView;
  }
  const actions = perm.actions ?? [];
  if (actions.includes(action)) {
    return true;
  }
  switch (action) {
    case 'create':
      return perm.canCreate;
    case 'update':
      return perm.canUpdate;
    case 'delete':
      return perm.canDelete;
    default:
      return false;
  }
}

/** 校验并去重模块下的操作级权限编码 */
function sanitizeModuleActions(
  moduleCode: string,
  incomingActions: string[] | undefined,
): string[] {
  const validCodes = new Set(getModuleActions(moduleCode).map((a) => a.code));
  if (!incomingActions || incomingActions.length === 0) return [];
  return Array.from(new Set(incomingActions.filter((a) => validCodes.has(a))));
}

/** 从候选数据权限列表中选取最高级别（'all' > 'self'） */
function pickMaxDataScope(scopes: Array<DataScope | null | undefined>): DataScope {
  let maxScope: DataScope = 'self';
  for (const scope of scopes) {
    if (!scope) continue;
    if (DATA_SCOPE_RANK[scope] > DATA_SCOPE_RANK[maxScope]) {
      maxScope = scope;
    }
  }
  return maxScope;
}

/** 合并两条模块权限（显示权限与细粒度操作权限均取并集） */
function mergeModulePermission(
  target: EffectiveModulePermission | undefined,
  incoming: {
    canView: boolean;
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    actions?: string[];
  },
): EffectiveModulePermission {
  const actions = Array.from(
    new Set([...(target?.actions ?? []), ...(incoming.actions ?? [])]),
  );
  const canCreate = Boolean(
    target?.canCreate || incoming.canCreate || actions.includes('create'),
  );
  const canUpdate = Boolean(
    target?.canUpdate || incoming.canUpdate || actions.includes('update'),
  );
  const canDelete = Boolean(
    target?.canDelete || incoming.canDelete || actions.includes('delete'),
  );
  // 若拥有任意写权限或操作权限，默认同时具备查看权限，避免出现有操作无查看的孤立状态
  const canView = Boolean(
    target?.canView ||
      incoming.canView ||
      canCreate ||
      canUpdate ||
      canDelete ||
      actions.length > 0,
  );
  return { canView, canCreate, canUpdate, canDelete, actions };
}

function toMenuModuleResponse(entity: MenuModuleEntity): MenuModuleResponse {
  return {
    id: entity.id,
    code: entity.code,
    name: entity.name,
    description: entity.description,
    icon: entity.icon,
    gradient: entity.gradient,
    glow: entity.glow,
    sortOrder: entity.sortOrder,
    isEnabled: entity.isEnabled,
    isSystem: entity.isSystem,
    availableActions: getModuleActions(entity.code),
  };
}

function toPermissionItemResponse(
  entity: Pick<
    RolePermissionEntity | UserPermissionEntity,
    'moduleCode' | 'canView' | 'canCreate' | 'canUpdate' | 'canDelete' | 'actions'
  >,
): ModulePermissionItemResponse {
  return {
    moduleCode: entity.moduleCode,
    canView: entity.canView,
    canCreate: entity.canCreate,
    canUpdate: entity.canUpdate,
    canDelete: entity.canDelete,
    actions: Array.isArray(entity.actions) ? entity.actions : [],
  };
}

/**
 * RBAC 角色与权限核心服务
 * - 账号性质仅区分超级管理员（users.role = 'admin'）与普通用户（users.role = 'user'）
 * - 超级管理员自动拥有全部菜单权限与最高数据权限（'all'）
 * - 普通用户同时存在角色权限与人员直授权限时：显示/操作权限取并集，数据权限取最大级别
 * - 超级管理员角色不支持通过接口创建、修改或删除，仅可通过 SQL 直接操作数据库
 */
@Injectable()
export class RbacService {
  constructor(
    @InjectRepository(MenuModuleEntity)
    private readonly menuRepo: Repository<MenuModuleEntity>,
    @InjectRepository(RoleEntity)
    private readonly roleRepo: Repository<RoleEntity>,
    @InjectRepository(UserRoleEntity)
    private readonly userRoleRepo: Repository<UserRoleEntity>,
    @InjectRepository(RolePermissionEntity)
    private readonly rolePermRepo: Repository<RolePermissionEntity>,
    @InjectRepository(UserPermissionEntity)
    private readonly userPermRepo: Repository<UserPermissionEntity>,
    @InjectRepository(UserDataScopeEntity)
    private readonly userDataScopeRepo: Repository<UserDataScopeEntity>,
    @InjectRepository(UserMenuAccessEntity)
    private readonly menuAccessRepo: Repository<UserMenuAccessEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
  ) {}

  /** 获取全部已启用的菜单功能模块（按排序号升序） */
  async listMenuModules(): Promise<MenuModuleResponse[]> {
    const rows = await this.menuRepo.find({
      where: { isEnabled: true },
      order: { sortOrder: 'ASC', code: 'ASC' },
    });
    return rows.map(toMenuModuleResponse);
  }

  /** 计算指定用户的完整菜单与权限上下文 */
  async getUserAccessContext(user: AuthUser): Promise<UserAccessContextResponse> {
    const isSuperAdmin = user.role === 'admin';
    const enabledMenus = await this.menuRepo.find({
      where: { isEnabled: true },
      order: { sortOrder: 'ASC', code: 'ASC' },
    });

    if (isSuperAdmin) {
      const permissions: Record<string, EffectiveModulePermission> = {};
      for (const menu of enabledMenus) {
        permissions[menu.code] = {
          canView: true,
          canCreate: true,
          canUpdate: true,
          canDelete: true,
          actions: getModuleActions(menu.code).map((a) => a.code),
        };
      }
      const recentModules = await this.getRecentModulesWithContext(
        user.id,
        enabledMenus,
        permissions,
        3,
      );
      return {
        userId: user.id,
        username: user.username,
        nickname: user.nickname,
        role: user.role,
        accountType: 'super_admin',
        isSuperAdmin: true,
        dataScope: 'all',
        roles: [
          {
            id: 'system-super-admin',
            code: SUPER_ADMIN_ROLE_CODE,
            name: '超级管理员',
            dataScope: 'all',
            isSystem: true,
          },
        ],
        menus: enabledMenus.map(toMenuModuleResponse),
        permissions,
        recentModules,
      };
    }

    const [userRoles, directPerms, directScopeRow] = await Promise.all([
      this.userRoleRepo.find({
        where: { userId: user.id },
        relations: { role: true },
      }),
      this.userPermRepo.find({ where: { userId: user.id } }),
      this.userDataScopeRepo.findOneBy({ userId: user.id }),
    ]);

    const activeRoles = userRoles
      .map((ur) => ur.role)
      .filter((r): r is RoleEntity => Boolean(r && r.isEnabled));

    const roleIds = activeRoles.map((r) => r.id);
    const rolePerms =
      roleIds.length > 0
        ? await this.rolePermRepo.find({ where: { roleId: In(roleIds) } })
        : [];

    const enabledCodeSet = new Set(enabledMenus.map((m) => m.code));
    const permissions: Record<string, EffectiveModulePermission> = {};

    // 聚合角色权限
    for (const rp of rolePerms) {
      if (!enabledCodeSet.has(rp.moduleCode)) continue;
      permissions[rp.moduleCode] = mergeModulePermission(
        permissions[rp.moduleCode],
        rp,
      );
    }

    // 聚合人员直授权限（取并集）
    for (const up of directPerms) {
      if (!enabledCodeSet.has(up.moduleCode)) continue;
      permissions[up.moduleCode] = mergeModulePermission(
        permissions[up.moduleCode],
        up,
      );
    }

    // 聚合数据权限（取最高级别：'all' > 'self'）
    const effectiveDataScope = pickMaxDataScope([
      ...activeRoles.map((r) => r.dataScope),
      directScopeRow?.dataScope,
    ]);

    const visibleMenus = enabledMenus.filter(
      (menu) => permissions[menu.code]?.canView === true,
    );

    const recentModules = await this.getRecentModulesWithContext(
      user.id,
      enabledMenus,
      permissions,
      3,
    );

    return {
      userId: user.id,
      username: user.username,
      nickname: user.nickname,
      role: user.role,
      accountType: 'user',
      isSuperAdmin: false,
      dataScope: effectiveDataScope,
      roles: activeRoles.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        dataScope: r.dataScope,
        isSystem: r.isSystem,
      })),
      menus: visibleMenus.map(toMenuModuleResponse),
      permissions,
      recentModules,
    };
  }

  /** 校验当前用户在指定菜单模块上是否具备所需操作权限（支持细粒度操作编码） */
  async requirePermission(
    user: AuthUser,
    moduleCode: string,
    action: string,
  ): Promise<UserAccessContextResponse> {
    const context = await this.getUserAccessContext(user);
    if (context.isSuperAdmin) return context;

    const perm = context.permissions[moduleCode];
    if (!isActionAllowed(perm, action)) {
      throw new ForbiddenException(`您没有「${moduleCode}」模块的 ${action} 操作权限`);
    }
    return context;
  }

  // --- 最近访问菜单记录（底部拓展坞） ---

  private async getRecentModulesWithContext(
    userId: string,
    enabledMenus: MenuModuleEntity[],
    permissions: Record<string, EffectiveModulePermission>,
    limit = 3,
  ): Promise<RecentModuleAccessResponse[]> {
    const menuMap = new Map(enabledMenus.map((m) => [m.code, m]));
    const rows = await this.menuAccessRepo.find({
      where: { userId },
      order: { visitedAt: 'DESC' },
      take: 20,
    });

    const result: RecentModuleAccessResponse[] = [];
    for (const row of rows) {
      const menu = menuMap.get(row.moduleCode);
      if (!menu) continue;
      if (!permissions[row.moduleCode]?.canView) continue;
      result.push({
        moduleCode: row.moduleCode,
        visitedAt: row.visitedAt.toISOString(),
        visitCount: row.visitCount,
        module: toMenuModuleResponse(menu),
      });
      if (result.length >= limit) break;
    }
    return result;
  }

  async getRecentModules(
    user: AuthUser,
    limit = 3,
  ): Promise<RecentModuleAccessResponse[]> {
    const ctx = await this.getUserAccessContext(user);
    if (limit === 3) return ctx.recentModules;
    const enabledMenus = await this.menuRepo.find({
      where: { isEnabled: true },
      order: { sortOrder: 'ASC', code: 'ASC' },
    });
    return this.getRecentModulesWithContext(
      user.id,
      enabledMenus,
      ctx.permissions,
      limit,
    );
  }

  async recordMenuAccess(
    user: AuthUser,
    moduleCode: string,
  ): Promise<RecentModuleAccessResponse[]> {
    const moduleEntity = await this.menuRepo.findOneBy({
      code: moduleCode,
      isEnabled: true,
    });
    if (!moduleEntity) {
      throw new NotFoundException(`未找到启用的功能模块：${moduleCode}`);
    }

    await this.requirePermission(user, moduleCode, 'view');

    const now = new Date();
    const existing = await this.menuAccessRepo.findOneBy({
      userId: user.id,
      moduleCode,
    });
    if (existing) {
      existing.visitedAt = now;
      existing.visitCount += 1;
      await this.menuAccessRepo.save(existing);
    } else {
      const created = this.menuAccessRepo.create({
        userId: user.id,
        moduleCode,
        visitedAt: now,
        visitCount: 1,
      });
      await this.menuAccessRepo.save(created);
    }

    return this.getRecentModules(user, 3);
  }

  // --- 角色管理 ---

  async listRoles(actor: AuthUser): Promise<RoleResponse[]> {
    const ctx = await this.requirePermission(actor, 'roles', 'view');
    const roles = await this.roleRepo.find({
      where:
        !ctx.isSuperAdmin && ctx.dataScope === 'self'
          ? { createdBy: actor.id }
          : undefined,
      order: { isSystem: 'DESC', createdAt: 'ASC' },
    });

    if (roles.length === 0) return [];
    const roleIds = roles.map((r) => r.id);

    const [perms, userRoleRows] = await Promise.all([
      this.rolePermRepo.find({ where: { roleId: In(roleIds) } }),
      this.userRoleRepo.find({ where: { roleId: In(roleIds) } }),
    ]);

    const permMap = new Map<string, ModulePermissionItemResponse[]>();
    for (const p of perms) {
      const list = permMap.get(p.roleId) ?? [];
      list.push(toPermissionItemResponse(p));
      permMap.set(p.roleId, list);
    }

    const memberCountMap = new Map<string, number>();
    for (const ur of userRoleRows) {
      memberCountMap.set(ur.roleId, (memberCountMap.get(ur.roleId) ?? 0) + 1);
    }

    return roles.map((role) => ({
      id: role.id,
      code: role.code,
      name: role.name,
      description: role.description,
      dataScope: role.dataScope,
      isSystem: role.isSystem,
      isEnabled: role.isEnabled,
      isDefault: role.isDefault,
      createdBy: role.createdBy,
      memberCount: memberCountMap.get(role.id) ?? 0,
      permissions: permMap.get(role.id) ?? [],
      createdAt: role.createdAt.toISOString(),
      updatedAt: role.updatedAt.toISOString(),
    }));
  }

  async createRole(actor: AuthUser, input: CreateRoleInput): Promise<RoleResponse> {
    await this.requirePermission(actor, 'roles', 'create');

    if (input.code === SUPER_ADMIN_ROLE_CODE) {
      throw new ForbiddenException(
        '超级管理员角色不支持通过接口创建，请直接通过 SQL 操作数据库',
      );
    }

    if (input.isDefault && !input.isEnabled) {
      throw new BadRequestException('停用的角色不能设置为默认角色');
    }

    try {
      const saved = await this.roleRepo.manager.transaction(async (manager) => {
        const repo = manager.getRepository(RoleEntity);
        if (input.isDefault) {
          await repo.update({ isDefault: true }, { isDefault: false });
        }
        const entity = repo.create({
          code: input.code,
          name: input.name,
          description: input.description ?? null,
          dataScope: input.dataScope,
          isSystem: false,
          isEnabled: input.isEnabled,
          isDefault: Boolean(input.isDefault),
          createdBy: actor.id,
        });
        return repo.save(entity);
      });
      return {
        id: saved.id,
        code: saved.code,
        name: saved.name,
        description: saved.description,
        dataScope: saved.dataScope,
        isSystem: saved.isSystem,
        isEnabled: saved.isEnabled,
        isDefault: saved.isDefault,
        createdBy: saved.createdBy,
        memberCount: 0,
        permissions: [],
        createdAt: saved.createdAt.toISOString(),
        updatedAt: saved.updatedAt.toISOString(),
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(`角色编码「${input.code}」已存在`);
      }
      throw error;
    }
  }

  async updateRole(
    actor: AuthUser,
    roleId: string,
    input: UpdateRoleInput,
  ): Promise<RoleResponse> {
    const ctx = await this.requirePermission(actor, 'roles', 'update');
    const role = await this.roleRepo.findOneBy({ id: roleId });
    if (!role) throw new NotFoundException('角色不存在');

    if (role.isSystem || role.code === SUPER_ADMIN_ROLE_CODE) {
      if (input.isDefault) {
        throw new ForbiddenException('超级管理员角色不能设置为默认角色');
      }
      throw new ForbiddenException(
        '超级管理员或系统内置角色不支持通过接口修改，请直接通过 SQL 操作数据库',
      );
    }

    if (!ctx.isSuperAdmin && ctx.dataScope === 'self' && role.createdBy !== actor.id) {
      throw new ForbiddenException('数据权限受限：仅可修改您自己创建的角色');
    }

    const nextEnabled = input.isEnabled ?? role.isEnabled;
    if (input.isDefault === true && !nextEnabled) {
      throw new BadRequestException('停用的角色不能设置为默认角色');
    }

    const saved = await this.roleRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(RoleEntity);
      if (input.isDefault === true) {
        await repo.update({ isDefault: true }, { isDefault: false });
      }
      if (input.name !== undefined) role.name = input.name;
      if (input.description !== undefined) role.description = input.description;
      if (input.dataScope !== undefined) role.dataScope = input.dataScope;
      if (input.isEnabled !== undefined) role.isEnabled = input.isEnabled;
      if (input.isDefault !== undefined) {
        role.isDefault = input.isDefault;
      } else if (!nextEnabled && role.isDefault) {
        // 停用默认角色时自动取消默认标记
        role.isDefault = false;
      }
      return repo.save(role);
    });
    const [perms, memberCount] = await Promise.all([
      this.rolePermRepo.find({ where: { roleId: saved.id } }),
      this.userRoleRepo.countBy({ roleId: saved.id }),
    ]);

    return {
      id: saved.id,
      code: saved.code,
      name: saved.name,
      description: saved.description,
      dataScope: saved.dataScope,
      isSystem: saved.isSystem,
      isEnabled: saved.isEnabled,
      isDefault: saved.isDefault,
      createdBy: saved.createdBy,
      memberCount,
      permissions: perms.map(toPermissionItemResponse),
      createdAt: saved.createdAt.toISOString(),
      updatedAt: saved.updatedAt.toISOString(),
    };
  }

  async deleteRole(actor: AuthUser, roleId: string): Promise<void> {
    const ctx = await this.requirePermission(actor, 'roles', 'delete');
    const role = await this.roleRepo.findOneBy({ id: roleId });
    if (!role) throw new NotFoundException('角色不存在');

    if (role.isSystem || role.code === SUPER_ADMIN_ROLE_CODE) {
      throw new ForbiddenException(
        '超级管理员或系统内置角色不支持通过接口删除，请直接通过 SQL 操作数据库',
      );
    }

    if (!ctx.isSuperAdmin && ctx.dataScope === 'self' && role.createdBy !== actor.id) {
      throw new ForbiddenException('数据权限受限：仅可删除您自己创建的角色');
    }

    await this.roleRepo.delete({ id: roleId });
  }

  async setRolePermissions(
    actor: AuthUser,
    roleId: string,
    permissions: ModulePermissionItemInput[],
  ): Promise<ModulePermissionItemResponse[]> {
    const ctx = await this.requirePermission(actor, 'permissions', 'update');
    const role = await this.roleRepo.findOneBy({ id: roleId });
    if (!role) throw new NotFoundException('角色不存在');

    if (role.isSystem || role.code === SUPER_ADMIN_ROLE_CODE) {
      throw new ForbiddenException(
        '超级管理员角色自动拥有全部权限，不支持通过接口修改',
      );
    }

    if (!ctx.isSuperAdmin && ctx.dataScope === 'self' && role.createdBy !== actor.id) {
      throw new ForbiddenException('数据权限受限：仅可配置您自己创建的角色权限');
    }

    const enabledMenus = await this.menuRepo.find({ where: { isEnabled: true } });
    const validCodes = new Set(enabledMenus.map((m) => m.code));
    const filtered = permissions
      .filter((p) => validCodes.has(p.moduleCode))
      .map((p) => {
        const actions = sanitizeModuleActions(p.moduleCode, p.actions);
        const canCreate = p.canCreate || actions.includes('create');
        const canUpdate = p.canUpdate || actions.includes('update');
        const canDelete = p.canDelete || actions.includes('delete');
        const hasAnyAction = canCreate || canUpdate || canDelete || actions.length > 0;
        return {
          moduleCode: p.moduleCode,
          canView: p.canView || hasAnyAction,
          canCreate,
          canUpdate,
          canDelete,
          actions,
        };
      })
      .filter((p) => p.canView);

    await this.rolePermRepo.delete({ roleId });
    if (filtered.length > 0) {
      const entities = filtered.map((p) =>
        this.rolePermRepo.create({
          roleId,
          moduleCode: p.moduleCode,
          canView: p.canView,
          canCreate: p.canCreate,
          canUpdate: p.canUpdate,
          canDelete: p.canDelete,
          actions: p.actions,
          createdBy: actor.id,
        }),
      );
      await this.rolePermRepo.save(entities);
    }

    const saved = await this.rolePermRepo.find({ where: { roleId } });
    return saved.map(toPermissionItemResponse);
  }

  // --- 人员权限管理 ---

  async listUsersWithAccess(actor: AuthUser): Promise<RbacUserSummaryResponse[]> {
    const ctx = await this.requirePermission(actor, 'permissions', 'view');

    const users = await this.userRepo.find({
      order: { role: 'ASC', username: 'ASC' },
    });
    const enabledMenus = await this.menuRepo.find({
      where: { isEnabled: true },
      order: { sortOrder: 'ASC' },
    });
    const enabledCodeSet = new Set(enabledMenus.map((m) => m.code));

    const visibleUsers =
      !ctx.isSuperAdmin && ctx.dataScope === 'self'
        ? users.filter((u) => u.id === actor.id)
        : users;

    if (visibleUsers.length === 0) return [];
    const userIds = visibleUsers.map((u) => u.id);

    const [userRoles, directPerms, directScopes] = await Promise.all([
      this.userRoleRepo.find({
        where: { userId: In(userIds) },
        relations: { role: true },
      }),
      this.userPermRepo.find({ where: { userId: In(userIds) } }),
      this.userDataScopeRepo.find({ where: { userId: In(userIds) } }),
    ]);

    const roleIds = Array.from(
      new Set(
        userRoles
          .map((ur) => ur.role?.id)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const rolePerms =
      roleIds.length > 0
        ? await this.rolePermRepo.find({ where: { roleId: In(roleIds) } })
        : [];

    const rolePermMap = new Map<string, RolePermissionEntity[]>();
    for (const rp of rolePerms) {
      const arr = rolePermMap.get(rp.roleId) ?? [];
      arr.push(rp);
      rolePermMap.set(rp.roleId, arr);
    }

    const userRoleMap = new Map<string, RoleEntity[]>();
    for (const ur of userRoles) {
      if (!ur.role) continue;
      const arr = userRoleMap.get(ur.userId) ?? [];
      arr.push(ur.role);
      userRoleMap.set(ur.userId, arr);
    }

    const directPermMap = new Map<string, UserPermissionEntity[]>();
    for (const dp of directPerms) {
      const arr = directPermMap.get(dp.userId) ?? [];
      arr.push(dp);
      directPermMap.set(dp.userId, arr);
    }

    const directScopeMap = new Map<string, DataScope>();
    for (const ds of directScopes) {
      directScopeMap.set(ds.userId, ds.dataScope);
    }

    return visibleUsers.map((u) => {
      const isSuperAdmin = u.role === 'admin';
      if (isSuperAdmin) {
        const allPerms: Record<string, EffectiveModulePermission> = {};
        for (const m of enabledMenus) {
          allPerms[m.code] = {
            canView: true,
            canCreate: true,
            canUpdate: true,
            canDelete: true,
            actions: getModuleActions(m.code).map((a) => a.code),
          };
        }
        return {
          id: u.id,
          username: u.username,
          nickname: u.nickname,
          role: u.role,
          accountType: 'super_admin',
          isSuperAdmin: true,
          status: u.status,
          roles: [
            {
              id: 'system-super-admin',
              code: SUPER_ADMIN_ROLE_CODE,
              name: '超级管理员',
              dataScope: 'all',
              isSystem: true,
            },
          ],
          directDataScope: 'all',
          effectiveDataScope: 'all',
          directPermissions: [],
          effectivePermissions: allPerms,
        };
      }

      const assignedRoles = (userRoleMap.get(u.id) ?? []).filter((r) => r.isEnabled);
      const userDirectPerms = directPermMap.get(u.id) ?? [];
      const directDataScope = directScopeMap.get(u.id) ?? null;

      const effectivePermissions: Record<string, EffectiveModulePermission> = {};
      for (const r of assignedRoles) {
        for (const rp of rolePermMap.get(r.id) ?? []) {
          if (!enabledCodeSet.has(rp.moduleCode)) continue;
          effectivePermissions[rp.moduleCode] = mergeModulePermission(
            effectivePermissions[rp.moduleCode],
            rp,
          );
        }
      }
      for (const dp of userDirectPerms) {
        if (!enabledCodeSet.has(dp.moduleCode)) continue;
        effectivePermissions[dp.moduleCode] = mergeModulePermission(
          effectivePermissions[dp.moduleCode],
          dp,
        );
      }

      const effectiveDataScope = pickMaxDataScope([
        ...assignedRoles.map((r) => r.dataScope),
        directDataScope,
      ]);

      return {
        id: u.id,
        username: u.username,
        nickname: u.nickname,
        role: u.role,
        accountType: 'user',
        isSuperAdmin: false,
        status: u.status,
        roles: assignedRoles.map((r) => ({
          id: r.id,
          code: r.code,
          name: r.name,
          dataScope: r.dataScope,
          isSystem: r.isSystem,
        })),
        directDataScope,
        effectiveDataScope,
        directPermissions: userDirectPerms.map(toPermissionItemResponse),
        effectivePermissions,
      };
    });
  }

  async setUserAccess(
    actor: AuthUser,
    targetUserId: string,
    input: SetUserAccessInput,
  ): Promise<RbacUserSummaryResponse> {
    await this.requirePermission(actor, 'permissions', 'update');

    const targetUser = await this.userRepo.findOneBy({ id: targetUserId });
    if (!targetUser) throw new NotFoundException('目标用户不存在');

    if (targetUser.role === 'admin') {
      throw new ForbiddenException(
        '超级管理员自动拥有全部权限，不支持通过接口修改，请直接通过 SQL 操作数据库',
      );
    }

    if (input.roleIds !== undefined) {
      if (input.roleIds.length > 0) {
        const roles = await this.roleRepo.find({
          where: { id: In(input.roleIds) },
        });
        if (roles.length !== input.roleIds.length) {
          throw new BadRequestException('部分指定角色不存在');
        }
        const hasSystemRole = roles.some(
          (r) => r.isSystem || r.code === SUPER_ADMIN_ROLE_CODE,
        );
        if (hasSystemRole) {
          throw new ForbiddenException(
            '超级管理员角色不支持通过接口分配，请直接通过 SQL 操作数据库',
          );
        }
      }

      await this.userRoleRepo.delete({ userId: targetUserId });
      if (input.roleIds.length > 0) {
        const rows = input.roleIds.map((roleId) =>
          this.userRoleRepo.create({
            userId: targetUserId,
            roleId,
            createdBy: actor.id,
          }),
        );
        await this.userRoleRepo.save(rows);
      }
    }

    if (input.directDataScope !== undefined) {
      if (input.directDataScope === null) {
        await this.userDataScopeRepo.delete({ userId: targetUserId });
      } else {
        await this.userDataScopeRepo.upsert(
          {
            userId: targetUserId,
            dataScope: input.directDataScope,
            updatedBy: actor.id,
          },
          { conflictPaths: ['userId'] },
        );
      }
    }

    if (input.directPermissions !== undefined) {
      const enabledMenus = await this.menuRepo.find({
        where: { isEnabled: true },
      });
      const validCodes = new Set(enabledMenus.map((m) => m.code));
      const filtered = input.directPermissions
        .filter((p) => validCodes.has(p.moduleCode))
        .map((p) => {
          const actions = sanitizeModuleActions(p.moduleCode, p.actions);
          const canCreate = p.canCreate || actions.includes('create');
          const canUpdate = p.canUpdate || actions.includes('update');
          const canDelete = p.canDelete || actions.includes('delete');
          const hasAnyAction = canCreate || canUpdate || canDelete || actions.length > 0;
          return {
            moduleCode: p.moduleCode,
            canView: p.canView || hasAnyAction,
            canCreate,
            canUpdate,
            canDelete,
            actions,
          };
        })
        .filter((p) => p.canView);

      await this.userPermRepo.delete({ userId: targetUserId });
      if (filtered.length > 0) {
        const entities = filtered.map((p) =>
          this.userPermRepo.create({
            userId: targetUserId,
            moduleCode: p.moduleCode,
            canView: p.canView,
            canCreate: p.canCreate,
            canUpdate: p.canUpdate,
            canDelete: p.canDelete,
            actions: p.actions,
            createdBy: actor.id,
          }),
        );
        await this.userPermRepo.save(entities);
      }
    }

    const list = await this.listUsersWithAccess(actor);
    const updated = list.find((u) => u.id === targetUserId);
    if (!updated) throw new NotFoundException('目标用户不存在');
    return updated;
  }
}
