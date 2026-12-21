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
import { FamilyEntity } from './family.entity.js';
import { UserEntity } from './user.entity.js';

/**
 * 家庭设置实体（表：family_settings）
 * 以 familyId + key 唯一键存储家庭维度的共享配置（替代原 family_misc_info）。
 */
@Entity('family_settings')
@Unique('uq_family_settings_family_key', ['familyId', 'key'])
export class FamilySettingEntity extends BaseEntity {
  /** 所属家庭 ID（外键关联 families.id；与 key 联合唯一） */
  @Index('idx_family_settings_family_id')
  @Column({ name: 'family_id', type: 'uuid' })
  familyId: string;

  /** 所属家庭实体（删除家庭时级联删除配置项，ON DELETE CASCADE） */
  @ManyToOne(() => FamilyEntity, (family) => family.settings, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'family_id' })
  family: Relation<FamilyEntity>;

  /** 家庭设置键名（同一家庭内唯一，如 budget_cycle、announcement 等） */
  @Column({ type: 'varchar', length: 100 })
  key: string;

  /** 家庭设置值（JSONB 格式，支持任意 JSON 类型或 null） */
  @Column({ type: 'jsonb', nullable: true })
  value: unknown;

  /** 最后修改该配置的用户 ID（外键关联 users.id；用户删除时置空） */
  @Column({ name: 'updated_by_id', type: 'uuid', nullable: true })
  updatedById: string | null;

  /** 最后修改该配置的用户实体（删除用户时保留配置记录，ON DELETE SET NULL） */
  @ManyToOne(() => UserEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: Relation<UserEntity> | null;
}
