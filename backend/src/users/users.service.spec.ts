import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  AuthenticationContext,
  PasswordHasher,
  TokenService,
} from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import type { AuthUser } from '../auth/auth.types.js';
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
});
