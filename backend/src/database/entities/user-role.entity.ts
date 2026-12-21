import { Column, Entity, Index, JoinColumn, ManyToOne, Unique, type Relation } from 'typeorm';
import { BaseEntity } from './base.entity.js';
import { UserEntity } from './user.entity.js';
import { RoleEntity } from './role.entity.js';

/**
 * 用户与角色关联实体（表：user_roles）
 * 记录普通用户所分配的业务角色，同一用户可绑定多个角色，权限聚合时取并集。
 */
@Entity('user_roles')
@Unique('uq_user_roles_user_role', ['userId', 'roleId'])
export class UserRoleEntity extends BaseEntity {
  /** 用户 ID（外键关联 users.id） */
  @Index('idx_user_roles_user_id')
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** 角色 ID（外键关联 roles.id） */
  @Index('idx_user_roles_role_id')
  @Column({ name: 'role_id', type: 'uuid' })
  roleId: string;

  /** 分配操作人用户 ID，可为空 */
  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  /** 关联用户实体（用户删除时级联删除：ON DELETE CASCADE） */
  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<UserEntity>;

  /** 关联角色实体（角色删除时级联删除：ON DELETE CASCADE） */
  @ManyToOne(() => RoleEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'role_id' })
  role: Relation<RoleEntity>;

  /** 关联分配操作人（操作人删除时置空：ON DELETE SET NULL） */
  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: Relation<UserEntity | null>;
}
