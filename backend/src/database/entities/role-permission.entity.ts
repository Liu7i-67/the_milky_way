import { Column, Entity, Index, JoinColumn, ManyToOne, Unique, type Relation } from 'typeorm';
import { BaseEntity } from './base.entity.js';
import { RoleEntity } from './role.entity.js';
import { UserEntity } from './user.entity.js';

/**
 * 角色菜单权限实体（表：role_permissions）
 * 定义某个角色在指定菜单功能模块上的可见与增删改操作权限。
 */
@Entity('role_permissions')
@Unique('uq_role_permissions_role_module', ['roleId', 'moduleCode'])
export class RolePermissionEntity extends BaseEntity {
  /** 角色 ID（外键关联 roles.id） */
  @Index('idx_role_permissions_role_id')
  @Column({ name: 'role_id', type: 'uuid' })
  roleId: string;

  /** 菜单模块编码（对应 menu_modules.code） */
  @Index('idx_role_permissions_module_code')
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

  /** 配置操作人用户 ID，可为空 */
  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  /** 关联角色实体（角色删除时级联删除：ON DELETE CASCADE） */
  @ManyToOne(() => RoleEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'role_id' })
  role: Relation<RoleEntity>;

  /** 关联配置操作人（操作人删除时置空：ON DELETE SET NULL） */
  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: Relation<UserEntity | null>;
}
