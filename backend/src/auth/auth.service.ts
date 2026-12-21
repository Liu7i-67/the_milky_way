import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AuthenticationContext,
  PasswordHasher,
  TokenService,
} from '@nestjs/authentication';
import type { IdentityProvider } from '../common/types/domain.types.js';
import type { FamilySummaryResponse } from '../families/families.mapper.js';
import { FamiliesService } from '../families/families.service.js';
import {
  toUserIdentityResponse,
  toUserResponse,
  type UserIdentityResponse,
  type UserResponse,
} from '../users/users.mapper.js';
import { UsersRepository } from '../users/users.repository.js';
import type { AuthUser } from './auth.types.js';
import type {
  LoginInput,
  RegisterInput,
  WechatCodeInput,
  WechatLoginAndBindInput,
} from './auth.schemas.js';
import { WechatOauthService } from './wechat-oauth.service.js';

export interface TokenPairResponse {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
}

export interface AuthSessionResponse extends TokenPairResponse {
  user: UserResponse;
  families: FamilySummaryResponse[];
}

export interface AuthMeResponse {
  user: UserResponse;
  identities: UserIdentityResponse[];
  families: FamilySummaryResponse[];
}

export type WechatLoginResponse =
  | ({ bound: true } & AuthSessionResponse)
  | { bound: false; provider: 'wechat_miniapp' };

@Injectable()
export class AuthService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly familiesService: FamiliesService,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokenService: TokenService,
    private readonly authContext: AuthenticationContext,
    private readonly wechatOauth: WechatOauthService,
  ) {}

  async register(input: RegisterInput): Promise<AuthSessionResponse> {
    const passwordHash = await this.passwordHasher.hash(input.password);
    const user = await this.usersRepository.create({
      username: input.username,
      nickname: input.nickname ?? input.username,
      email: input.email ?? null,
      phone: input.phone ?? null,
      passwordHash,
      role: 'user',
      status: 'active',
    });

    if (input.initialFamilyName) {
      await this.authContext.run({ user }, () =>
        this.familiesService.createFamily({
          name: input.initialFamilyName!,
        }),
      );
    }

    return this.buildSessionResponse(user, 'password');
  }

  async login(input: LoginInput): Promise<AuthSessionResponse> {
    const user = await this.verifyPasswordCredentials(
      input.username,
      input.password,
    );
    return this.buildSessionResponse(user, 'password');
  }

  async refresh(refreshToken: string): Promise<TokenPairResponse> {
    try {
      const pair = await this.tokenService.refresh(refreshToken);
      return {
        accessToken: pair.accessToken,
        expiresIn: pair.expiresIn,
        refreshToken: pair.refreshToken,
      };
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async logout(refreshToken: string): Promise<void> {
    await this.tokenService.revoke(refreshToken);
  }

  async logoutAll(): Promise<void> {
    const user = this.authContext.requireUser();
    await this.tokenService.revokeAll(user.id);
  }

  async getMe(): Promise<AuthMeResponse> {
    const user = this.authContext.requireUser();
    const [freshUser, identities, families] = await Promise.all([
      this.usersRepository.findById(user.id),
      this.usersRepository.listIdentitiesByUserId(user.id),
      this.familiesService.listFamiliesForUser(user.id),
    ]);
    if (!freshUser) throw new NotFoundException('User not found');

    return {
      user: toUserResponse(freshUser),
      identities: identities.map(toUserIdentityResponse),
      families,
    };
  }

  async wechatLogin(input: WechatCodeInput): Promise<WechatLoginResponse> {
    const wx = await this.wechatOauth.exchangeCode(input.code);
    const identity = await this.usersRepository.findIdentityByProviderSubject(
      'wechat_miniapp',
      wx.openId,
    );
    if (!identity) {
      return { bound: false, provider: 'wechat_miniapp' };
    }

    const user = await this.usersRepository.findActiveById(identity.userId);
    if (!user) {
      throw new UnauthorizedException('Account is disabled or unavailable');
    }

    const session = await this.buildSessionResponse(user, 'wechat_miniapp');
    return { bound: true, ...session };
  }

  async wechatLoginAndBind(
    input: WechatLoginAndBindInput,
  ): Promise<AuthSessionResponse> {
    const user = await this.verifyPasswordCredentials(
      input.username,
      input.password,
    );
    const wx = await this.wechatOauth.exchangeCode(input.code);

    const existing = await this.usersRepository.findIdentityByProviderSubject(
      'wechat_miniapp',
      wx.openId,
    );

    if (existing && existing.userId !== user.id) {
      throw new ConflictException(
        'This WeChat account is already bound to another user',
      );
    }

    if (!existing) {
      await this.usersRepository.linkIdentity({
        userId: user.id,
        provider: 'wechat_miniapp',
        providerSubject: wx.openId,
        unionId: wx.unionId,
      });
    }

    return this.buildSessionResponse(user, 'wechat_miniapp');
  }

  async bindWechatToCurrentUser(
    input: WechatCodeInput,
  ): Promise<UserIdentityResponse> {
    const user = this.authContext.requireUser();
    const wx = await this.wechatOauth.exchangeCode(input.code);
    const identity = await this.usersRepository.linkIdentity({
      userId: user.id,
      provider: 'wechat_miniapp',
      providerSubject: wx.openId,
      unionId: wx.unionId,
    });
    return toUserIdentityResponse(identity);
  }

  async unbindIdentity(provider: IdentityProvider): Promise<void> {
    const user = this.authContext.requireUser();
    const [credentials, identities] = await Promise.all([
      this.usersRepository.findCredentialsById(user.id),
      this.usersRepository.listIdentitiesByUserId(user.id),
    ]);

    const hasTarget = identities.some((i) => i.provider === provider);
    if (!hasTarget) {
      throw new NotFoundException(`Identity "${provider}" is not linked`);
    }

    const hasOtherAuth =
      Boolean(credentials?.passwordHash) || identities.length > 1;
    if (!hasOtherAuth) {
      throw new BadRequestException(
        'Cannot unlink your last login method; set a password first',
      );
    }

    await this.usersRepository.unlinkIdentity(user.id, provider);
  }

  // --- 内部辅助方法 ---

  private async verifyPasswordCredentials(
    username: string,
    password: string,
  ): Promise<AuthUser> {
    const found = await this.usersRepository.findCredentialsByUsername(username);
    // 即使用户不存在或未设置密码，也必须执行虚拟哈希校验，以防通过响应耗时枚举用户名
    const valid = await this.passwordHasher.verify(
      password,
      found?.passwordHash ?? undefined,
    );

    if (!valid || !found || found.user.status !== 'active') {
      throw new UnauthorizedException('Invalid username or password');
    }

    if (
      found.passwordHash &&
      this.passwordHasher.needsRehash(found.passwordHash)
    ) {
      const upgraded = await this.passwordHasher.hash(password);
      await this.usersRepository.updatePasswordHash(found.user.id, upgraded);
    }

    return found.user;
  }

  private async buildSessionResponse(
    user: AuthUser,
    method: string,
  ): Promise<AuthSessionResponse> {
    const now = new Date();
    const [issued, families] = await Promise.all([
      this.tokenService.issue(user.id, { method }),
      this.familiesService.listFamiliesForUser(user.id),
      this.usersRepository.touchLastLogin(user.id, now),
    ]);

    const userWithLoginTime: AuthUser = { ...user, lastLoginAt: now };

    return {
      accessToken: issued.accessToken,
      expiresIn: issued.expiresIn,
      refreshToken: issued.refreshToken,
      user: toUserResponse(userWithLoginTime),
      families,
    };
  }
}
