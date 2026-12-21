import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AuthenticationContext,
  PasswordHasher,
  TokenService,
} from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { FamiliesService } from '../families/families.service.js';
import { UsersRepository } from '../users/users.repository.js';
import { AuthService } from './auth.service.js';
import type { AuthUser } from './auth.types.js';
import { WechatOauthService } from './wechat-oauth.service.js';

const now = new Date('2026-12-21T04:00:00.000Z');
const activeUser: AuthUser = {
  id: '00000000-0000-0000-0000-000000000010',
  username: 'alice',
  nickname: 'Alice',
  avatar: null,
  email: null,
  phone: null,
  role: 'user',
  status: 'active',
  lastLoginAt: null,
  createdAt: now,
  updatedAt: now,
};

describe('AuthService', () => {
  const usersRepository = {
    findCredentialsByUsername: vi.fn(),
    findCredentialsById: vi.fn(),
    findById: vi.fn(),
    findActiveById: vi.fn(),
    create: vi.fn(),
    updatePasswordHash: vi.fn(),
    touchLastLogin: vi.fn(),
    findIdentityByProviderSubject: vi.fn(),
    listIdentitiesByUserId: vi.fn(),
    linkIdentity: vi.fn(),
    unlinkIdentity: vi.fn(),
  };

  const familiesService = {
    createFamily: vi.fn(),
    listFamiliesForUser: vi.fn(),
  };

  const passwordHasher = {
    hash: vi.fn(),
    verify: vi.fn(),
    needsRehash: vi.fn(),
  };

  const tokenService = {
    issue: vi.fn(),
    refresh: vi.fn(),
    revoke: vi.fn(),
    revokeAll: vi.fn(),
  };

  const authContext = {
    requireUser: vi.fn(() => activeUser),
    run: vi.fn((_ctx: unknown, fn: () => unknown) => fn()),
  };

  const wechatOauth = {
    exchangeCode: vi.fn(),
  };

  let service: AuthService;

  beforeEach(async () => {
    vi.clearAllMocks();
    authContext.requireUser.mockReturnValue(activeUser);
    familiesService.listFamiliesForUser.mockResolvedValue([]);
    tokenService.issue.mockResolvedValue({
      accessToken: 'access-1',
      expiresIn: 900,
      refreshToken: 'refresh-1',
    });

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersRepository, useValue: usersRepository },
        { provide: FamiliesService, useValue: familiesService },
        { provide: PasswordHasher, useValue: passwordHasher },
        { provide: TokenService, useValue: tokenService },
        { provide: AuthenticationContext, useValue: authContext },
        { provide: WechatOauthService, useValue: wechatOauth },
      ],
    }).compile();

    service = moduleRef.get(AuthService);
  });

  it('always calls passwordHasher.verify even when user is missing (timing-safe)', async () => {
    usersRepository.findCredentialsByUsername.mockResolvedValue(null);
    passwordHasher.verify.mockResolvedValue(false);

    await expect(
      service.login({ username: 'ghost', password: 'wrong' }),
    ).rejects.toThrow(UnauthorizedException);

    expect(passwordHasher.verify).toHaveBeenCalledWith('wrong', undefined);
  });

  it('rejects disabled accounts after password verification', async () => {
    usersRepository.findCredentialsByUsername.mockResolvedValue({
      user: { ...activeUser, status: 'disabled' },
      passwordHash: 'hash',
    });
    passwordHasher.verify.mockResolvedValue(true);

    await expect(
      service.login({ username: 'alice', password: 'secret' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('logs in active user and returns token pair + user + families', async () => {
    usersRepository.findCredentialsByUsername.mockResolvedValue({
      user: activeUser,
      passwordHash: 'hash',
    });
    passwordHasher.verify.mockResolvedValue(true);
    passwordHasher.needsRehash.mockReturnValue(false);

    const res = await service.login({ username: 'alice', password: 'secret' });

    expect(res.accessToken).toBe('access-1');
    expect(res.refreshToken).toBe('refresh-1');
    expect(res.user.username).toBe('alice');
    expect(res.families).toEqual([]);
    expect(usersRepository.touchLastLogin).toHaveBeenCalledTimes(1);
  });

  it('registers user and creates initial family when requested', async () => {
    passwordHasher.hash.mockResolvedValue('hashed-pw');
    usersRepository.create.mockResolvedValue(activeUser);

    await service.register({
      username: 'alice',
      password: 'strong-password',
      initialFamilyName: '温馨小家',
    });

    expect(usersRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'alice',
        passwordHash: 'hashed-pw',
      }),
    );
    expect(familiesService.createFamily).toHaveBeenCalledWith({
      name: '温馨小家',
    });
  });

  it('maps refresh failures to UnauthorizedException', async () => {
    tokenService.refresh.mockRejectedValue(new Error('reused'));
    await expect(service.refresh('bad-token')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('returns bound=false when WeChat openid is not linked yet', async () => {
    wechatOauth.exchangeCode.mockResolvedValue({
      openId: 'openid-new',
      unionId: null,
    });
    usersRepository.findIdentityByProviderSubject.mockResolvedValue(null);

    const res = await service.wechatLogin({ code: 'wx-code' });
    expect(res).toEqual({ bound: false, provider: 'wechat_miniapp' });
  });

  it('rejects wechatLoginAndBind if openid is already bound to another user', async () => {
    usersRepository.findCredentialsByUsername.mockResolvedValue({
      user: activeUser,
      passwordHash: 'hash',
    });
    passwordHasher.verify.mockResolvedValue(true);
    passwordHasher.needsRehash.mockReturnValue(false);
    wechatOauth.exchangeCode.mockResolvedValue({
      openId: 'openid-taken',
      unionId: null,
    });
    usersRepository.findIdentityByProviderSubject.mockResolvedValue({
      userId: 'other-user-id',
      provider: 'wechat_miniapp',
      providerSubject: 'openid-taken',
    });

    await expect(
      service.wechatLoginAndBind({
        username: 'alice',
        password: 'secret',
        code: 'wx-code',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('prevents unlinking the last login method', async () => {
    usersRepository.findCredentialsById.mockResolvedValue({
      user: activeUser,
      passwordHash: null,
    });
    usersRepository.listIdentitiesByUserId.mockResolvedValue([
      {
        provider: 'wechat_miniapp',
        unionId: null,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await expect(service.unbindIdentity('wechat_miniapp')).rejects.toThrow(
      BadRequestException,
    );
  });
});
