import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { UserEntity } from './user.entity.js';

/**
 * 刷新令牌实体（表：auth_refresh_tokens）
 * 用于持久化 @nestjs/authentication 的一次性轮换 Refresh Token，支持多实例部署与重放窃取检测。
 */
@Entity('auth_refresh_tokens')
export class AuthRefreshTokenEntity {
  /** 刷新令牌主键（原始不透明令牌的 SHA-256 哈希值，禁止明文落库） */
  @PrimaryColumn({ type: 'varchar', length: 128 })
  id: string;

  /** 令牌家族 ID（同一次登录及其后续每次轮换共享同一个 familyId，用于重放检测后整族吊销） */
  @Index('idx_auth_refresh_tokens_family_id')
  @Column({ name: 'family_id', type: 'varchar', length: 128 })
  familyId: string;

  /** 令牌所属用户 ID（外键关联 users.id） */
  @Index('idx_auth_refresh_tokens_user_id')
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** 令牌所属用户实体（删除用户时级联删除令牌，ON DELETE CASCADE） */
  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<UserEntity>;

  /** 该令牌的签发时间（UTC，由 TokenService 时钟写入） */
  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  /** 单枚刷新令牌的过期时间（UTC） */
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  /** 整个令牌家族的绝对过期时间（UTC，无论轮换多少次均不可超过该时间，亦用于定期清理过期记录） */
  @Index('idx_auth_refresh_tokens_family_expires_at')
  @Column({ name: 'family_expires_at', type: 'timestamptz' })
  familyExpiresAt: Date;

  /** 令牌被消费（轮换使用）的时间（UTC）；为空表示未使用，非空再次提交将触发重放吊销 */
  @Column({ name: 'used_at', type: 'timestamptz', nullable: true })
  usedAt: Date | null;

  /** 登录时附带的令牌声明快照（JSONB，如认证方式 amr、auth_time 等，用于刷新时保持会话语义一致） */
  @Column({ type: 'jsonb', nullable: true })
  claims: Record<string, unknown> | null;
}

/**
 * 已吊销令牌家族实体（表：auth_revoked_token_families）
 * 独立记录被吊销的 familyId，确保并发竞态下稍后写入的同族令牌也被判定为已失效。
 */
@Entity('auth_revoked_token_families')
export class AuthRevokedTokenFamilyEntity {
  /** 被吊销的令牌家族 ID（主键） */
  @PrimaryColumn({ name: 'family_id', type: 'varchar', length: 128 })
  familyId: string;

  /** 关联的用户 ID（按用户全端登出时写入，单族吊销时可为空） */
  @Index('idx_auth_revoked_token_families_user_id')
  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  /** 令牌家族被吊销的时间（UTC） */
  @Column({ name: 'revoked_at', type: 'timestamptz' })
  revokedAt: Date;
}
