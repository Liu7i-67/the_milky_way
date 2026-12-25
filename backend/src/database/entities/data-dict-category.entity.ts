import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import { BaseEntity } from './base.entity.js';
import { FamilyEntity } from './family.entity.js';

/**
 * 通用数据字典分类实体（表：data_dict_categories）
 * 用于归类通用数据字典项，通过可空 family_id 同时支持系统全局分类与家庭私有分类。
 * 分类生命周期由业务事务自动维护（新增/移入自动创建，无剩余字典项时自动回收），不提供独立增删改接口。
 */
@Entity('data_dict_categories')
@Index('uq_data_dict_categories_global_name', ['name'], {
  unique: true,
  where: '"family_id" IS NULL',
})
@Index('uq_data_dict_categories_family_name', ['familyId', 'name'], {
  unique: true,
  where: '"family_id" IS NOT NULL',
})
export class DataDictCategoryEntity extends BaseEntity {
  /** 所属家庭 ID（外键关联 families.id，可空；NULL 表示系统全局分类，非空表示家庭私有分类） */
  @Index('idx_data_dict_categories_family_id')
  @Column({ name: 'family_id', type: 'uuid', nullable: true })
  familyId: string | null;

  /**
   * 所属家庭实体（删除家庭时级联删除该家庭分类，ON DELETE CASCADE）
   * 说明：常规业务为软停用家庭；运维如需物理删除 families 行，应先删除该家庭的 data_dict_items 再删 families。
   */
  @ManyToOne(() => FamilyEntity, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'family_id' })
  family: Relation<FamilyEntity | null>;

  /** 分类名称（最大 100 字符，写入前去除首尾空格；全局与同家庭内分别受部分唯一索引约束） */
  @Column({ type: 'varchar', length: 100 })
  name: string;
}
