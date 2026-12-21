import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  Unique,
  type Relation,
} from 'typeorm';
import type { IdentityProvider } from '../../common/types/domain.types.js';
import { BaseEntity } from './base.entity.js';
import { UserEntity } from './user.entity.js';

/**
 * 用户第三方登录身份实体（表：user_identities）
 * 支持一个账号绑定多个外部平台身份（如微信小程序、微信 App、Apple、GitHub 等）。
 */
@Entity('user_identities')
@Unique('uq_user_identities_provider_subject', ['provider', 'providerSubject'])
@Unique('uq_user_identities_user_provider', ['userId', 'provider'])
export class UserIdentityEntity extends BaseEntity {
  /** 所属用户 ID（外键关联 users.id） */
  @Index('idx_user_identities_user_id')
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** 所属用户实体（删除用户时级联删除该身份绑定，ON DELETE CASCADE） */
  @ManyToOne(() => UserEntity, (user) => user.identities, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_id' })
  user: Relation<UserEntity>;

  /** 身份提供方标识，如 'wechat_miniapp' | 'wechat_app' | 'apple' | 'github' */
  @Column({ type: 'varchar', length: 32 })
  provider: IdentityProvider;

  /** 外部平台唯一用户标识（如微信小程序 openid；与 provider 联合唯一） */
  @Column({ name: 'provider_subject', type: 'varchar', length: 128 })
  providerSubject: string;

  /** 跨应用统一标识（如微信生态 unionid，用于小程序与 App 账号互通），可为空 */
  @Index('idx_user_identities_union_id', { where: '"union_id" IS NOT NULL' })
  @Column({ name: 'union_id', type: 'varchar', length: 128, nullable: true })
  unionId: string | null;

  /** 第三方平台返回的附加元数据（JSONB 存储，如昵称快照、地区等），可为空 */
  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;
}
