import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import type { DataScope } from '../../common/types/domain.types.js';
import { BaseEntity } from './base.entity.js';
import { UserEntity } from './user.entity.js';

/**
 * 系统角色实体（表：roles）
 * 定义业务角色及其默认数据权限范围；内置超级管理员角色（is_system=true）禁止通过接口创建、修改或删除。
 */
@Entity('roles')
export class RoleEntity extends BaseEntity {
  /** 角色唯一编码（如 family_manager、viewer、super_admin） */
  @Index('idx_roles_code', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  code: string;

  /** 角色显示名称 */
  @Column({ type: 'varchar', length: 64 })
  name: string;

  /** 角色用途描述，可为空 */
  @Column({ type: 'varchar', length: 255, nullable: true })
  description: string | null;

  /** 角色数据权限级别：'self' 我创建的 | 'all' 全部，默认 'self' */
  @Column({ name: 'data_scope', type: 'varchar', length: 16, default: 'self' })
  dataScope: DataScope;

  /** 是否系统内置角色（内置超级管理员角色禁止通过接口修改或删除） */
  @Column({ name: 'is_system', type: 'boolean', default: false })
  isSystem: boolean;

  /** 是否启用该角色（禁用后其权限不参与用户权限聚合） */
  @Column({ name: 'is_enabled', type: 'boolean', default: true })
  isEnabled: boolean;

  /** 是否为默认角色（新建普通人员未显式指定角色时自动绑定；系统内置超级管理员角色不可设为默认） */
  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault: boolean;

  /** 创建人用户 ID（用于「我创建的」数据权限过滤），可为空（如 SQL 初始化的内置角色） */
  @Index('idx_roles_created_by')
  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  /** 关联创建人账号（用户被删除时置为 NULL：ON DELETE SET NULL） */
  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: Relation<UserEntity | null>;
}
