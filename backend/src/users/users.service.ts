import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuthenticationContext,
  PasswordHasher,
  TokenService,
} from '@nestjs/authentication';
import type { CursorPage } from '../common/schemas/pagination.schema.js';
import {
  toUserPreferenceResponse,
  toUserResponse,
  type UserPreferenceResponse,
  type UserResponse,
} from './users.mapper.js';
import { UsersRepository } from './users.repository.js';
import type {
  AdminCreateUserInput,
  AdminResetPasswordInput,
  AdminUpdateUserInput,
  ChangePasswordInput,
  ListUsersQuery,
  UpdateProfileInput,
} from './users.schemas.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokenService: TokenService,
    private readonly authContext: AuthenticationContext,
  ) {}

  async getMe(): Promise<UserResponse> {
    const user = this.authContext.requireUser();
    const fresh = await this.usersRepository.findById(user.id);
    if (!fresh) throw new NotFoundException('User not found');
    return toUserResponse(fresh);
  }

  async updateMe(input: UpdateProfileInput): Promise<UserResponse> {
    const user = this.authContext.requireUser();
    const updated = await this.usersRepository.updateFields(user.id, input);
    if (!updated) throw new NotFoundException('User not found');
    return toUserResponse(updated);
  }

  async changeMyPassword(input: ChangePasswordInput): Promise<void> {
    const user = this.authContext.requireUser();
    const credentials = await this.usersRepository.findCredentialsById(user.id);
    if (!credentials) throw new NotFoundException('User not found');

    if (credentials.passwordHash) {
      const valid = await this.passwordHasher.verify(
        input.oldPassword,
        credentials.passwordHash,
      );
      if (!valid) {
        throw new BadRequestException('Current password is incorrect');
      }
    }

    const newHash = await this.passwordHasher.hash(input.newPassword);
    await this.usersRepository.updatePasswordHash(user.id, newHash);
    await this.tokenService.revokeAll(user.id);
  }

  // --- 个人偏好设置 ---

  async listMyPreferences(): Promise<UserPreferenceResponse[]> {
    const user = this.authContext.requireUser();
    const prefs = await this.usersRepository.listPreferences(user.id);
    return prefs.map(toUserPreferenceResponse);
  }

  async getMyPreference(key: string): Promise<UserPreferenceResponse> {
    const user = this.authContext.requireUser();
    const pref = await this.usersRepository.getPreference(user.id, key);
    if (!pref) throw new NotFoundException(`Preference "${key}" not found`);
    return toUserPreferenceResponse(pref);
  }

  async upsertMyPreference(
    key: string,
    value: unknown,
  ): Promise<UserPreferenceResponse> {
    const user = this.authContext.requireUser();
    const pref = await this.usersRepository.upsertPreference(
      user.id,
      key,
      value,
    );
    return toUserPreferenceResponse(pref);
  }

  async deleteMyPreference(key: string): Promise<void> {
    const user = this.authContext.requireUser();
    const deleted = await this.usersRepository.deletePreference(user.id, key);
    if (!deleted) throw new NotFoundException(`Preference "${key}" not found`);
  }

  // --- 管理员账号管理 ---

  async listUsers(query: ListUsersQuery): Promise<CursorPage<UserResponse>> {
    const page = await this.usersRepository.page(query);
    return {
      items: page.items.map(toUserResponse),
      nextCursor: page.nextCursor,
    };
  }

  async getUserById(id: string): Promise<UserResponse> {
    const user = await this.usersRepository.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return toUserResponse(user);
  }

  async adminCreateUser(input: AdminCreateUserInput): Promise<UserResponse> {
    if (input.role === 'admin') {
      throw new ForbiddenException(
        '超级管理员账号不支持通过接口创建，请直接通过 SQL 操作数据库',
      );
    }
    const passwordHash = await this.passwordHasher.hash(input.password);
    const created = await this.usersRepository.create({
      username: input.username,
      nickname: input.nickname,
      avatar: input.avatar,
      email: input.email,
      phone: input.phone,
      passwordHash,
      role: 'user',
      status: input.status,
    });
    return toUserResponse(created);
  }

  async adminUpdateUser(
    id: string,
    input: AdminUpdateUserInput,
  ): Promise<UserResponse> {
    const actor = this.authContext.requireUser();
    if (actor.id === id && input.status === 'disabled') {
      throw new BadRequestException('Cannot disable your own account');
    }
    if (actor.id === id && input.role === 'user') {
      throw new BadRequestException('Cannot remove your own admin role');
    }
    if (input.role === 'admin') {
      throw new ForbiddenException(
        '超级管理员角色不支持通过接口授予，请直接通过 SQL 操作数据库',
      );
    }

    const target = await this.usersRepository.findById(id);
    if (!target) throw new NotFoundException('User not found');

    if (
      target.role === 'admin' &&
      (input.role !== undefined || input.status !== undefined)
    ) {
      throw new ForbiddenException(
        '超级管理员账号的性质与状态不支持通过接口修改，请直接通过 SQL 操作数据库',
      );
    }

    const updated = await this.usersRepository.updateFields(id, input);
    if (!updated) throw new NotFoundException('User not found');

    if (input.status === 'disabled') {
      await this.tokenService.revokeAll(id);
    }

    return toUserResponse(updated);
  }

  async adminResetPassword(
    id: string,
    input: AdminResetPasswordInput,
  ): Promise<void> {
    const newHash = await this.passwordHasher.hash(input.newPassword);
    const updated = await this.usersRepository.updatePasswordHash(id, newHash);
    if (!updated) throw new NotFoundException('User not found');
    await this.tokenService.revokeAll(id);
  }
}
