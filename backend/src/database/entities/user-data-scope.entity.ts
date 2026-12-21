import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import type { DataScope } from '../../common/types/domain.types.js';
import { BaseEntity } from './base.entity.js';
import { UserEntity } from './user.entity.js';

/**
 * 人员直授数据权限实体（表：user_data_scopes）
 * 为指定用户单独配置数据权限级别；与该用户所属角色的数据权限同时存在时取最高级别。
 */
@Entity('user_data_scopes')
export class UserDataScopeEntity extends BaseEntity {
  /** 用户 ID（唯一，外键关联 users.id） */
  @Index('idx_user_data_scopes_user_id', { unique: true })
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** 直授数据权限级别：'self' 我创建的 | 'all' 全部，默认 'self' */
  @Column({ name: 'data_scope', type: 'varchar', length: 16, default: 'self' })
  dataScope: DataScope;

  /** 最近一次配置操作人用户 ID，可为空 */
  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy: string | null;

  /** 关联用户实体（用户删除时级联删除：ON DELETE CASCADE） */
  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<UserEntity>;

  /** 关联操作人（操作人删除时置空：ON DELETE SET NULL） */
  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updater: Relation<UserEntity | null>;
}
