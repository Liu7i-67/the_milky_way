import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import type { FamilyInviteRole } from '../../common/types/domain.types.js';
import { FamilyEntity } from './family.entity.js';
import { UserEntity } from './user.entity.js';

/**
 * 家庭邀请码实体（表：family_invitations）
 * 用于通过短邀请码安全邀请新成员加入指定家庭，支持限制角色、使用次数、有效期与手动吊销。
 */
@Entity('family_invitations')
export class FamilyInvitationEntity {
  /** 主键 ID（UUID） */
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** 目标家庭 ID（外键关联 families.id） */
  @Index('idx_family_invitations_family_id')
  @Column({ name: 'family_id', type: 'uuid' })
  familyId: string;

  /** 目标家庭实体（删除家庭时级联删除邀请码，ON DELETE CASCADE） */
  @ManyToOne(() => FamilyEntity, (family) => family.invitations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'family_id' })
  family: Relation<FamilyEntity>;

  /** 唯一短邀请码（去除易混淆字符后的大写字母数字组合，全局唯一） */
  @Index('idx_family_invitations_code', { unique: true })
  @Column({ type: 'varchar', length: 32 })
  code: string;

  /** 使用此邀请码加入后授予的家庭角色：'admin' | 'member' | 'guest'（不可直接授予 owner），默认 'member' */
  @Column({ type: 'varchar', length: 16, default: 'member' })
  role: FamilyInviteRole;

  /** 邀请码创建者用户 ID（外键关联 users.id；用户删除时置空） */
  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  /** 邀请码创建者用户实体（删除用户时保留邀请码记录，ON DELETE SET NULL） */
  @ManyToOne(() => UserEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: Relation<UserEntity> | null;

  /** 最大可使用次数（为空表示不限次数；非空时数据库约束 > 0） */
  @Column({ name: 'max_uses', type: 'int', nullable: true })
  maxUses: number | null;

  /** 已被成功使用的次数（加入时通过原子条件 UPDATE 自增，防止并发超用） */
  @Column({ name: 'used_count', type: 'int', default: 0 })
  usedCount: number;

  /** 邀请码过期时间（UTC） */
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  /** 邀请码被手动吊销的时间（UTC）；为空表示未吊销 */
  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  /** 邀请码创建时间（UTC，创建时自动写入） */
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
