import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  AuthenticationStorage,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from '@nestjs/authentication';
import { IsNull, LessThan, Repository, type QueryDeepPartialEntity } from 'typeorm';
import {
  AuthRefreshTokenEntity,
  AuthRevokedTokenFamilyEntity,
} from '../database/entities/auth-refresh-token.entity.js';

@Injectable()
export class TypeOrmRefreshTokenStore implements RefreshTokenStore {
  constructor(
    @InjectRepository(AuthRefreshTokenEntity)
    private readonly tokens: Repository<AuthRefreshTokenEntity>,
    @InjectRepository(AuthRevokedTokenFamilyEntity)
    private readonly revokedFamilies: Repository<AuthRevokedTokenFamilyEntity>,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ refreshTokens: this });
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const row = await this.tokens.findOneBy({ id });
    if (!row) return undefined;
    return {
      id: row.id,
      familyId: row.familyId,
      userId: row.userId,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      familyExpiresAt: row.familyExpiresAt,
      ...(row.usedAt ? { usedAt: row.usedAt } : {}),
      ...(row.claims ? { claims: row.claims } : {}),
    };
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    await this.tokens.insert({
      id: record.id,
      familyId: record.familyId,
      userId: record.userId,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      familyExpiresAt: record.familyExpiresAt,
      usedAt: record.usedAt ?? null,
      claims: (record.claims ?? null) as QueryDeepPartialEntity<
        Record<string, unknown> | null
      >,
    });

    // 顺带清理家族绝对有效期已过的令牌，避免数据表无限增长
    await this.tokens.delete({
      familyExpiresAt: LessThan(record.createdAt),
    });
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    const result = await this.tokens.update(
      { id, usedAt: IsNull() },
      { usedAt: at },
    );
    return (result.affected ?? 0) === 1;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.revokedFamilies
      .createQueryBuilder()
      .insert()
      .into(AuthRevokedTokenFamilyEntity)
      .values({ familyId, userId: null, revokedAt: new Date() })
      .orIgnore()
      .execute();
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const found = await this.revokedFamilies.findOneBy({ familyId });
    return found !== null;
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    await this.revokedFamilies.query(
      `
      INSERT INTO "auth_revoked_token_families" ("family_id", "user_id", "revoked_at")
      SELECT DISTINCT "family_id", "user_id", now()
      FROM "auth_refresh_tokens"
      WHERE "user_id" = $1
      ON CONFLICT ("family_id") DO NOTHING
      `,
      [userId],
    );
  }
}
