import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  AuthenticationContext,
  PasswordHasher,
  TokenService,
} from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import type { AuthUser } from '../auth/auth.types.js';
import { RoleEntity } from '../database/entities/role.entity.js';
import { UserRoleEntity } from '../database/entities/user-role.entity.js';
import { UsersRepository } from './users.repository.js';
import { UsersService } from './users.service.js';

const now = new Date('2026-12-21T04:00:00.000Z');
const adminUser: AuthUser = {
  id: '00000000-0000-0000-0000-000000000001',
  username: 'admin',
  nickname: 'Admin',
  avatar: null,
  email: null,
  phone: null,
  role: 'admin',
  status: 'active',
  lastLoginAt: null,
  createdAt: now,
  updatedAt: now,
};

describe('UsersService', () => {
  const usersRepository = {
    findById: vi.fn(),
    findCredentialsById: vi.fn(),
    updateFields: vi.fn(),
    updatePasswordHash: vi.fn(),
    page: vi.fn(),
    create: vi.fn(),
    listPreferences: vi.fn(),
    getPreference: vi.fn(),
    upsertPreference: vi.fn(),
    deletePreference: vi.fn(),
  };

  const passwordHasher = {
    hash: vi.fn(),
    verify: vi.fn(),
  };

  const tokenService = {
    revokeAll: vi.fn(),
  };

  const authContext = {
    requireUser: vi.fn(() => adminUser),
  };

  const roleRepo = {
    find: vi.fn(),
    findOneBy: vi.fn(),
  };

  const userRoleManagerRepo = {
    delete: vi.fn(),
    create: vi.fn((data: unknown) => data),
    save: vi.fn(),
  };

  const userRoleRepo = {
    manager: {
      transaction: vi.fn(async (cb: (manager: unknown) => Promise<unknown>) =>
        cb({
          getRepository: () => userRoleManagerRepo,
        }),
      ),
    },
  };

  let service: UsersService;

  beforeEach(async () => {
    vi.clearAllMocks();
    authContext.requireUser.mockReturnValue(adminUser);

    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: UsersRepository, useValue: usersRepository },
        { provide: PasswordHasher, useValue: passwordHasher },
        { provide: TokenService, useValue: tokenService },
        { provide: AuthenticationContext, useValue: authContext },
        { provide: getRepositoryToken(RoleEntity), useValue: roleRepo },
        { provide: getRepositoryToken(UserRoleEntity), useValue: userRoleRepo },
      ],
    }).compile();

    service = moduleRef.get(UsersService);
  });

  it('rejects password change if current password does not match', async () => {
    usersRepository.findCredentialsById.mockResolvedValue({
      user: adminUser,
      passwordHash: 'old-hash',
    });
    passwordHasher.verify.mockResolvedValue(false);

    await expect(
      service.changeMyPassword({
        oldPassword: 'wrong',
        newPassword: 'new-strong-password',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(tokenService.revokeAll).not.toHaveBeenCalled();
  });

  it('changes password and revokes all refresh tokens', async () => {
    usersRepository.findCredentialsById.mockResolvedValue({
      user: adminUser,
      passwordHash: 'old-hash',
    });
    passwordHasher.verify.mockResolvedValue(true);
    passwordHasher.hash.mockResolvedValue('new-hash');

    await service.changeMyPassword({
      oldPassword: 'correct',
      newPassword: 'new-strong-password',
    });

    expect(usersRepository.updatePasswordHash).toHaveBeenCalledWith(
      adminUser.id,
      'new-hash',
    );
    expect(tokenService.revokeAll).toHaveBeenCalledWith(adminUser.id);
  });

  it('prevents admin from disabling their own account', async () => {
    await expect(
      service.adminUpdateUser(adminUser.id, { status: 'disabled' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('revokes all tokens when admin disables another user', async () => {
    const targetId = '00000000-0000-0000-0000-000000000099';
    usersRepository.findById.mockResolvedValue({
      ...adminUser,
      id: targetId,
      role: 'user',
      status: 'active',
    });
    usersRepository.updateFields.mockResolvedValue({
      ...adminUser,
      id: targetId,
      role: 'user',
      status: 'disabled',
    });

    await service.adminUpdateUser(targetId, { status: 'disabled' });
    expect(tokenService.revokeAll).toHaveBeenCalledWith(targetId);
  });

  it('throws 404 when preference is missing', async () => {
    usersRepository.getPreference.mockResolvedValue(null);
    await expect(service.getMyPreference('theme')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('binds default role automatically when creating a user without roleIds', async () => {
    const defaultRoleId = '00000000-0000-0000-0000-000000000010';
    const createdId = '00000000-0000-0000-0000-000000000020';
    roleRepo.findOneBy.mockResolvedValue({
      id: defaultRoleId,
      code: 'member',
      isDefault: true,
      isEnabled: true,
      isSystem: false,
    });
    passwordHasher.hash.mockResolvedValue('hashed-pwd');
    usersRepository.create.mockResolvedValue({
      ...adminUser,
      id: createdId,
      username: 'newuser',
      role: 'user',
    });

    await service.adminCreateUser({
      username: 'newuser',
      password: 'strong-password-1',
      role: 'user',
      status: 'active',
    });

    expect(roleRepo.findOneBy).toHaveBeenCalledWith({
      isDefault: true,
      isEnabled: true,
      isSystem: false,
    });
    expect(userRoleManagerRepo.delete).toHaveBeenCalledWith({ userId: createdId });
    expect(userRoleManagerRepo.save).toHaveBeenCalledWith([
      { userId: createdId, roleId: defaultRoleId, createdBy: adminUser.id },
    ]);
  });
});
