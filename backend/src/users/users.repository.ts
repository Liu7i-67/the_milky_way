import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  ILike,
  MoreThan,
  Repository,
  type FindOptionsWhere,
  type QueryDeepPartialEntity,
} from 'typeorm';
import type { AuthUser } from '../auth/auth.types.js';
import { isUniqueViolation } from '../common/errors/pg-errors.js';
import type { CursorPage } from '../common/schemas/pagination.schema.js';
import type {
  IdentityProvider,
  UserRole,
  UserStatus,
} from '../common/types/domain.types.js';
import { UserEntity } from '../database/entities/user.entity.js';
import { UserIdentityEntity } from '../database/entities/user-identity.entity.js';
import { UserPreferenceEntity } from '../database/entities/user-preference.entity.js';
import { toAuthUser } from './users.mapper.js';
import type { ListUsersQuery } from './users.schemas.js';

export interface UserWithCredentials {
  user: AuthUser;
  passwordHash: string | null;
}

export interface CreateUserData {
  username: string;
  nickname?: string;
  avatar?: string | null;
  email?: string | null;
  phone?: string | null;
  passwordHash?: string | null;
  role?: UserRole;
  status?: UserStatus;
}

export interface UpdateUserData {
  nickname?: string;
  avatar?: string | null;
  email?: string | null;
  phone?: string | null;
  role?: UserRole;
  status?: UserStatus;
}

export interface LinkIdentityData {
  userId: string;
  provider: IdentityProvider;
  providerSubject: string;
  unionId?: string | null;
  metadata?: Record<string, unknown> | null;
}

@Injectable()
export class UsersRepository {
  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    @InjectRepository(UserIdentityEntity)
    private readonly identities: Repository<UserIdentityEntity>,
    @InjectRepository(UserPreferenceEntity)
    private readonly preferences: Repository<UserPreferenceEntity>,
  ) {}

  async findById(id: string): Promise<AuthUser | null> {
    const found = await this.users.findOneBy({ id });
    return found ? toAuthUser(found) : null;
  }

  async findActiveById(id: string): Promise<AuthUser | null> {
    const found = await this.users.findOneBy({ id, status: 'active' });
    return found ? toAuthUser(found) : null;
  }

  async findByUsername(username: string): Promise<AuthUser | null> {
    const found = await this.users.findOneBy({ username: username.toLowerCase() });
    return found ? toAuthUser(found) : null;
  }

  async findCredentialsByUsername(
    username: string,
  ): Promise<UserWithCredentials | null> {
    const found = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.username = :username', { username: username.toLowerCase() })
      .getOne();

    if (!found) return null;
    return {
      user: toAuthUser(found),
      passwordHash: found.passwordHash,
    };
  }

  async findCredentialsById(id: string): Promise<UserWithCredentials | null> {
    const found = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id })
      .getOne();

    if (!found) return null;
    return {
      user: toAuthUser(found),
      passwordHash: found.passwordHash,
    };
  }

  async create(data: CreateUserData): Promise<AuthUser> {
    try {
      const entity = this.users.create({
        username: data.username.toLowerCase(),
        nickname: data.nickname ?? data.username,
        avatar: data.avatar ?? null,
        email: data.email ?? null,
        phone: data.phone ?? null,
        passwordHash: data.passwordHash ?? null,
        role: data.role ?? 'user',
        status: data.status ?? 'active',
      });
      const saved = await this.users.save(entity);
      return toAuthUser(saved);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'Username, email, or phone is already registered',
        );
      }
      throw error;
    }
  }

  async updateFields(id: string, changes: UpdateUserData): Promise<AuthUser | null> {
    try {
      if (Object.keys(changes).length === 0) {
        return this.findById(id);
      }
      const result = await this.users.update({ id }, changes);
      if (!result.affected) return null;
      return this.findById(id);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Email or phone is already registered');
      }
      throw error;
    }
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<boolean> {
    const result = await this.users.update({ id }, { passwordHash });
    return (result.affected ?? 0) > 0;
  }

  async touchLastLogin(id: string, at: Date): Promise<void> {
    await this.users.update({ id }, { lastLoginAt: at });
  }

  async page(query: ListUsersQuery): Promise<CursorPage<AuthUser>> {
    const baseWhere: FindOptionsWhere<UserEntity> = {};
    if (query.status) baseWhere.status = query.status;
    if (query.role) baseWhere.role = query.role;
    if (query.cursor) baseWhere.id = MoreThan(query.cursor);

    const where: FindOptionsWhere<UserEntity> | FindOptionsWhere<UserEntity>[] =
      query.search
        ? [
            { ...baseWhere, username: ILike(`%${query.search}%`) },
            { ...baseWhere, nickname: ILike(`%${query.search}%`) },
          ]
        : baseWhere;

    const rows = await this.users.find({
      where,
      order: { id: 'ASC' },
      take: query.limit + 1,
    });

    const items = rows.slice(0, query.limit).map(toAuthUser);
    return {
      items,
      nextCursor: rows.length > query.limit ? items[items.length - 1].id : null,
    };
  }

  // --- 外部身份绑定 ---

  async findIdentityByProviderSubject(
    provider: IdentityProvider,
    providerSubject: string,
  ): Promise<UserIdentityEntity | null> {
    return this.identities.findOneBy({ provider, providerSubject });
  }

  async listIdentitiesByUserId(userId: string): Promise<UserIdentityEntity[]> {
    return this.identities.find({
      where: { userId },
      order: { createdAt: 'ASC' },
    });
  }

  async linkIdentity(data: LinkIdentityData): Promise<UserIdentityEntity> {
    try {
      const entity = this.identities.create({
        userId: data.userId,
        provider: data.provider,
        providerSubject: data.providerSubject,
        unionId: data.unionId ?? null,
        metadata: data.metadata ?? null,
      });
      return await this.identities.save(entity);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'This identity is already linked to an account',
        );
      }
      throw error;
    }
  }

  async unlinkIdentity(
    userId: string,
    provider: IdentityProvider,
  ): Promise<boolean> {
    const result = await this.identities.delete({ userId, provider });
    return (result.affected ?? 0) > 0;
  }

  // --- 个人偏好设置 ---

  async listPreferences(userId: string): Promise<UserPreferenceEntity[]> {
    return this.preferences.find({
      where: { userId },
      order: { key: 'ASC' },
    });
  }

  async getPreference(
    userId: string,
    key: string,
  ): Promise<UserPreferenceEntity | null> {
    return this.preferences.findOneBy({ userId, key });
  }

  async upsertPreference(
    userId: string,
    key: string,
    value: unknown,
  ): Promise<UserPreferenceEntity> {
    await this.preferences.upsert(
      {
        userId,
        key,
        value: value as QueryDeepPartialEntity<unknown>,
      },
      { conflictPaths: ['userId', 'key'] },
    );
    return this.preferences.findOneByOrFail({ userId, key });
  }

  async deletePreference(userId: string, key: string): Promise<boolean> {
    const result = await this.preferences.delete({ userId, key });
    return (result.affected ?? 0) > 0;
  }
}
