import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import type { FamilyRole } from '../../common/types/domain.types.js';
import { FamilyEntity } from './family.entity.js';
import { UserEntity } from './user.entity.js';

/**
 * 家庭成员关联实体（表：family_members）
 * 记录用户与家庭的多对多关系及成员在该家庭内的角色权限与状态。
 */
@Entity('family_members')
@Unique('uq_family_members_family_user', ['familyId', 'userId'])
export class FamilyMemberEntity {
  /** 主键 ID（UUID） */
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** 所属家庭 ID（外键关联 families.id；与 userId 联合唯一） */
  @Index('idx_family_members_family_id')
  @Column({ name: 'family_id', type: 'uuid' })
  familyId: string;

  /** 所属家庭实体（删除家庭时级联删除成员记录，ON DELETE CASCADE） */
  @ManyToOne(() => FamilyEntity, (family) => family.members, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'family_id' })
  family: Relation<FamilyEntity>;

  /** 成员对应的用户 ID（外键关联 users.id；与 familyId 联合唯一） */
  @Index('idx_family_members_user_id')
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** 成员对应的用户实体（删除用户时级联删除成员记录，ON DELETE CASCADE） */
  @ManyToOne(() => UserEntity, (user) => user.memberships, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_id' })
  user: Relation<UserEntity>;

  /** 成员在家庭内的角色：'owner' 所有者 | 'admin' 管理员 | 'member' 普通成员 | 'guest' 访客只读，默认 'member' */
  @Column({ type: 'varchar', length: 16, default: 'member' })
  role: FamilyRole;

  /** 成员在该家庭内的备注名/称呼（如「爸爸」「妈妈」），可为空 */
  @Column({ type: 'varchar', length: 64, nullable: true })
  alias: string | null;

  /** 成员关系是否有效（false 表示已退出或被移出家庭，再次加入时可重新激活） */
  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  /** 该成员最近一次访问/切换到此家庭的时间（UTC），用于家庭列表排序 */
  @Column({ name: 'last_access_at', type: 'timestamptz', nullable: true })
  lastAccessAt: Date | null;

  /** 加入家庭的时间（UTC，创建时自动写入） */
  @CreateDateColumn({ name: 'joined_at', type: 'timestamptz' })
  joinedAt: Date;

  /** 成员信息最后更新时间（UTC，更新时自动维护） */
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
