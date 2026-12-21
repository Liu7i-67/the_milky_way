import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  type Relation,
} from 'typeorm';
import { BaseEntity } from './base.entity.js';
import { UserEntity } from './user.entity.js';
import { FamilyMemberEntity } from './family-member.entity.js';
import { FamilySettingEntity } from './family-setting.entity.js';
import { FamilyInvitationEntity } from './family-invitation.entity.js';

/**
 * 家庭实体（表：families）
 * 表示一个独立的协作空间，用于隔离家庭成员、账本、食材、便签、相册等业务数据。
 */
@Entity('families')
export class FamilyEntity extends BaseEntity {
  /** 家庭名称 */
  @Column({ type: 'varchar', length: 100 })
  name: string;

  /** 家庭头像 URL 或对象存储路径，可为空 */
  @Column({ type: 'varchar', length: 512, nullable: true })
  avatar: string | null;

  /** 家庭简介或描述信息，可为空 */
  @Column({ type: 'varchar', length: 255, nullable: true })
  description: string | null;

  /** 创建者用户 ID（外键关联 users.id；创建者账号删除时置空） */
  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  /** 创建者用户实体（删除用户时保留家庭记录，ON DELETE SET NULL） */
  @ManyToOne(() => UserEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: Relation<UserEntity> | null;

  /** 家庭是否处于启用状态（false 表示已软停用/解散，业务查询默认过滤停用家庭） */
  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  /** 关联的家庭成员列表（一对多） */
  @OneToMany(() => FamilyMemberEntity, (member) => member.family)
  members: Relation<FamilyMemberEntity[]>;

  /** 关联的家庭设置项列表（一对多） */
  @OneToMany(() => FamilySettingEntity, (setting) => setting.family)
  settings: Relation<FamilySettingEntity[]>;

  /** 关联的家庭邀请码列表（一对多） */
  @OneToMany(() => FamilyInvitationEntity, (invite) => invite.family)
  invitations: Relation<FamilyInvitationEntity[]>;
}
