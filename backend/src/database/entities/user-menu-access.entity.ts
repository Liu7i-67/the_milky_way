import { Column, Entity, Index, JoinColumn, ManyToOne, Unique, type Relation } from 'typeorm';
import { BaseEntity } from './base.entity.js';
import { UserEntity } from './user.entity.js';

/**
 * 用户菜单最近访问记录实体（表：user_menu_accesses）
 * 持久化记录每个用户访问过的功能模块、最新访问时间及累计次数，用于前端底部拓展坞展示最近三个模块。
 */
@Entity('user_menu_accesses')
@Unique('uq_user_menu_accesses_user_module', ['userId', 'moduleCode'])
@Index('idx_user_menu_accesses_user_visited', ['userId', 'visitedAt'])
export class UserMenuAccessEntity extends BaseEntity {
  /** 用户 ID（外键关联 users.id） */
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** 菜单功能模块编码（对应 menu_modules.code） */
  @Column({ name: 'module_code', type: 'varchar', length: 64 })
  moduleCode: string;

  /** 最近一次访问时间（UTC，timestamptz） */
  @Column({ name: 'visited_at', type: 'timestamptz' })
  visitedAt: Date;

  /** 累计访问次数，默认 1 */
  @Column({ name: 'visit_count', type: 'integer', default: 1 })
  visitCount: number;

  /** 关联用户实体（用户删除时级联删除：ON DELETE CASCADE） */
  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<UserEntity>;
}
