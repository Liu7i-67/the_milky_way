import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  Unique,
  type Relation,
} from 'typeorm';
import { BaseEntity } from './base.entity.js';
import { UserEntity } from './user.entity.js';

/**
 * 用户个人偏好设置实体（表：user_preferences）
 * 以 userId + key 唯一键存储用户的个性化配置（替代原 user_misc_info）。
 */
@Entity('user_preferences')
@Unique('uq_user_preferences_user_key', ['userId', 'key'])
export class UserPreferenceEntity extends BaseEntity {
  /** 所属用户 ID（外键关联 users.id） */
  @Index('idx_user_preferences_user_id')
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** 所属用户实体（删除用户时级联删除偏好设置，ON DELETE CASCADE） */
  @ManyToOne(() => UserEntity, (user) => user.preferences, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_id' })
  user: Relation<UserEntity>;

  /** 偏好配置键名（同一用户下唯一，如 theme、default_family_id 等） */
  @Column({ type: 'varchar', length: 100 })
  key: string;

  /** 偏好配置值（JSONB 格式，支持任意 JSON 类型或 null） */
  @Column({ type: 'jsonb', nullable: true })
  value: unknown;
}
