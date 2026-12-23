import { Column, Entity, Index, JoinColumn, ManyToOne, Unique, type Relation } from 'typeorm';
import { BaseEntity } from './base.entity.js';
import { UserEntity } from './user.entity.js';

/**
 * 人员直授菜单权限实体（表：user_permissions）
 * 记录直接授予指定用户的菜单与操作权限；与角色权限同时存在时取并集。
 */
@Entity('user_permissions')
@Unique('uq_user_permissions_user_module', ['userId', 'moduleCode'])
export class UserPermissionEntity extends BaseEntity {
  /** 被授权用户 ID（外键关联 users.id） */
  @Index('idx_user_permissions_user_id')
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** 菜单模块编码（对应 menu_modules.code） */
  @Index('idx_user_permissions_module_code')
  @Column({ name: 'module_code', type: 'varchar', length: 64 })
  moduleCode: string;

  /** 是否允许查看/显示该菜单模块 */
  @Column({ name: 'can_view', type: 'boolean', default: true })
  canView: boolean;

  /** 是否允许在该模块下新增数据 */
  @Column({ name: 'can_create', type: 'boolean', default: false })
  canCreate: boolean;

  /** 是否允许在该模块下修改数据 */
  @Column({ name: 'can_update', type: 'boolean', default: false })
  canUpdate: boolean;

  /** 是否允许在该模块下删除数据 */
  @Column({ name: 'can_delete', type: 'boolean', default: false })
  canDelete: boolean;

  /** 模块细粒度操作权限编码列表（JSONB 字符串数组，如 ['create', 'edit_family']） */
  @Column({ name: 'actions', type: 'jsonb', default: () => "'[]'::jsonb" })
  actions: string[];

  /** 授权操作人用户 ID，可为空 */
  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  /** 关联被授权用户实体（用户删除时级联删除：ON DELETE CASCADE） */
  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<UserEntity>;

  /** 关联授权操作人（操作人删除时置空：ON DELETE SET NULL） */
  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: Relation<UserEntity | null>;
}
