import { ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../auth/auth.types.js';
import type { MenuModuleEntity } from '../database/entities/menu-module.entity.js';
import type { RoleEntity } from '../database/entities/role.entity.js';
import type { RolePermissionEntity } from '../database/entities/role-permission.entity.js';
import type { UserDataScopeEntity } from '../database/entities/user-data-scope.entity.js';
import type { UserEntity } from '../database/entities/user.entity.js';
import type { UserMenuAccessEntity } from '../database/entities/user-menu-access.entity.js';
import type { UserPermissionEntity } from '../database/entities/user-permission.entity.js';
import type { UserRoleEntity } from '../database/entities/user-role.entity.js';
import { RbacService } from './rbac.service.js';

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  const now = new Date('2026-12-21T00:00:00.000Z');
  return {
    id: 'user-1',
    username: 'normal_user',
    nickname: '普通用户',
    avatar: null,
    email: null,
    phone: null,
    role: 'user',
    status: 'active',
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeMenu(code: string, name: string, sortOrder: number): MenuModuleEntity {
  return {
    id: `menu-${code}`,
    code,
    name,
    description: `${name}说明`,
    icon: 'LayoutDashboard',
    gradient: 'from-sky-400 to-blue-600',
    glow: 'shadow-sky-500/35',
    sortOrder,
    isEnabled: true,
    isSystem: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as MenuModuleEntity;
}

describe('RbacService', () => {
  const menuRepo = { find: vi.fn(), findOneBy: vi.fn() };
  const roleRepo = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    create: vi.fn((x: unknown) => x),
    save: vi.fn(),
    delete: vi.fn(),
  };
  const userRoleRepo = {
    find: vi.fn(),
    countBy: vi.fn(),
    create: vi.fn((x: unknown) => x),
    save: vi.fn(),
    delete: vi.fn(),
  };
  const rolePermRepo = {
    find: vi.fn(),
    create: vi.fn((x: unknown) => x),
    save: vi.fn(),
    delete: vi.fn(),
  };
  const userPermRepo = {
    find: vi.fn(),
    create: vi.fn((x: unknown) => x),
    save: vi.fn(),
    delete: vi.fn(),
  };
  const userDataScopeRepo = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    upsert: vi.fn(),
    delete: vi.fn(),
  };
  const menuAccessRepo = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    create: vi.fn((x: unknown) => x),
    save: vi.fn(),
  };
  const userRepo = { find: vi.fn(), findOneBy: vi.fn() };

  let service: RbacService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new RbacService(
      menuRepo as unknown as import('typeorm').Repository<MenuModuleEntity>,
      roleRepo as unknown as import('typeorm').Repository<RoleEntity>,
      userRoleRepo as unknown as import('typeorm').Repository<UserRoleEntity>,
      rolePermRepo as unknown as import('typeorm').Repository<RolePermissionEntity>,
      userPermRepo as unknown as import('typeorm').Repository<UserPermissionEntity>,
      userDataScopeRepo as unknown as import('typeorm').Repository<UserDataScopeEntity>,
      menuAccessRepo as unknown as import('typeorm').Repository<UserMenuAccessEntity>,
      userRepo as unknown as import('typeorm').Repository<UserEntity>,
    );
  });

  it('超级管理员自动拥有所有菜单权限和最高数据权限（all）', async () => {
    const menus = [
      makeMenu('dashboard', '工作台', 10),
      makeMenu('roles', '角色管理', 20),
      makeMenu('permissions', '权限管理', 30),
    ];
    menuRepo.find.mockResolvedValue(menus);
    menuAccessRepo.find.mockResolvedValue([]);

    const ctx = await service.getUserAccessContext(
      makeUser({ id: 'qbb-id', username: 'qbb', role: 'admin' }),
    );

    expect(ctx.isSuperAdmin).toBe(true);
    expect(ctx.accountType).toBe('super_admin');
    expect(ctx.dataScope).toBe('all');
    expect(ctx.menus).toHaveLength(3);
    expect(ctx.permissions.roles).toEqual({
      canView: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true,
      actions: ['create', 'update', 'delete'],
    });
  });

  it('普通用户同时拥有角色权限和人员直授权限时，显示权限取并集，数据权限取最大级别', async () => {
    const menus = [
      makeMenu('dashboard', '工作台', 10),
      makeMenu('roles', '角色管理', 20),
      makeMenu('docs', '文档中心', 30),
    ];
    menuRepo.find.mockResolvedValue(menus);
    userRoleRepo.find.mockResolvedValue([
      {
        role: {
          id: 'role-a',
          code: 'editor',
          name: '编辑',
          dataScope: 'self',
          isSystem: false,
          isEnabled: true,
        },
      },
    ]);
    rolePermRepo.find.mockResolvedValue([
      {
        roleId: 'role-a',
        moduleCode: 'dashboard',
        canView: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
      },
    ]);
    userPermRepo.find.mockResolvedValue([
      {
        userId: 'user-1',
        moduleCode: 'dashboard',
        canView: true,
        canCreate: true,
        canUpdate: false,
        canDelete: false,
      },
      {
        userId: 'user-1',
        moduleCode: 'docs',
        canView: true,
        canCreate: false,
        canUpdate: true,
        canDelete: false,
      },
    ]);
    userDataScopeRepo.findOneBy.mockResolvedValue({
      userId: 'user-1',
      dataScope: 'all',
    });
    menuAccessRepo.find.mockResolvedValue([]);

    const ctx = await service.getUserAccessContext(makeUser());

    expect(ctx.isSuperAdmin).toBe(false);
    expect(ctx.dataScope).toBe('all');
    expect(ctx.menus.map((m) => m.code)).toEqual(['dashboard', 'docs']);
    expect(ctx.permissions.dashboard).toEqual({
      canView: true,
      canCreate: true,
      canUpdate: false,
      canDelete: false,
      actions: [],
    });
    expect(ctx.permissions.docs).toEqual({
      canView: true,
      canCreate: false,
      canUpdate: true,
      canDelete: false,
      actions: [],
    });
    expect(ctx.permissions.roles).toBeUndefined();
  });

  it('禁止通过接口创建超级管理员角色', async () => {
    const admin = makeUser({ role: 'admin' });
    menuRepo.find.mockResolvedValue([makeMenu('roles', '角色管理', 20)]);
    menuAccessRepo.find.mockResolvedValue([]);

    await expect(
      service.createRole(admin, {
        code: 'super_admin',
        name: '超级管理员',
        dataScope: 'all',
        isEnabled: true,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('禁止通过接口修改系统内置角色或超级管理员用户的权限', async () => {
    const admin = makeUser({ role: 'admin' });
    menuRepo.find.mockResolvedValue([
      makeMenu('roles', '角色管理', 20),
      makeMenu('permissions', '权限管理', 30),
    ]);
    menuAccessRepo.find.mockResolvedValue([]);

    roleRepo.findOneBy.mockResolvedValue({
      id: 'sys-role',
      code: 'super_admin',
      name: '超级管理员',
      isSystem: true,
      dataScope: 'all',
      createdBy: null,
    });

    await expect(
      service.updateRole(admin, 'sys-role', { name: '篡改角色' }),
    ).rejects.toThrow(ForbiddenException);

    userRepo.findOneBy.mockResolvedValue({
      id: 'qbb-id',
      username: 'qbb',
      role: 'admin',
    });

    await expect(
      service.setUserAccess(admin, 'qbb-id', { roleIds: [] }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('细粒度操作权限仅在显式授权后放行，仅查看权限无法通过操作校验', async () => {
    const menus = [makeMenu('families', '家庭管理', 62)];
    menuRepo.find.mockResolvedValue(menus);
    userRoleRepo.find.mockResolvedValue([]);
    rolePermRepo.find.mockResolvedValue([]);
    userPermRepo.find.mockResolvedValue([
      {
        userId: 'lly-id',
        moduleCode: 'families',
        canView: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        actions: [],
      },
    ]);
    userDataScopeRepo.findOneBy.mockResolvedValue(null);
    menuAccessRepo.find.mockResolvedValue([]);

    const lly = makeUser({ id: 'lly-id', username: 'lly', role: 'user' });
    await expect(
      service.requirePermission(lly, 'families', 'view'),
    ).resolves.toBeDefined();
    await expect(
      service.requirePermission(lly, 'families', 'create'),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.requirePermission(lly, 'families', 'create_invitation'),
    ).rejects.toThrow(ForbiddenException);

    // 仅授予「生成邀请码」操作后，允许 create_invitation，但仍拒绝 edit_family
    userPermRepo.find.mockResolvedValue([
      {
        userId: 'lly-id',
        moduleCode: 'families',
        canView: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        actions: ['create_invitation'],
      },
    ]);
    await expect(
      service.requirePermission(lly, 'families', 'create_invitation'),
    ).resolves.toBeDefined();
    await expect(
      service.requirePermission(lly, 'families', 'edit_family'),
    ).rejects.toThrow(ForbiddenException);
  });
});
