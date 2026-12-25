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
import { DataDictCategoryEntity } from './data-dict-category.entity.js';
import { FamilyEntity } from './family.entity.js';
import { UserEntity } from './user.entity.js';

/**
 * 通用数据字典项实体（表：data_dict_items）
 * 用于存储轻量级枚举、配置项、文案片段、标签及简单键值参数，支持系统全局与家庭私有两种作用域。
 * 同一分类内不允许出现同名 title（联合唯一约束 uq_data_dict_items_category_title）。
 */
@Entity('data_dict_items')
@Unique('uq_data_dict_items_category_title', ['categoryId', 'title'])
@Index('idx_data_dict_items_category_sort', [
  'categoryId',
  'sortOrder',
  'createdAt',
])
@Index('idx_data_dict_items_created_at', ['createdAt'])
@Index('idx_data_dict_items_updated_at', ['updatedAt'])
export class DataDictItemEntity extends BaseEntity {
  /** 所属家庭 ID（外键关联 families.id，可空；冗余自所属分类，事务内强制与 category.familyId 一致；NULL 表示系统全局） */
  @Index('idx_data_dict_items_family_id')
  @Column({ name: 'family_id', type: 'uuid', nullable: true })
  familyId: string | null;

  /** 所属家庭实体（物理删除家庭时级联删除该家庭字典项，ON DELETE CASCADE） */
  @ManyToOne(() => FamilyEntity, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'family_id' })
  family: Relation<FamilyEntity | null>;

  /** 所属分类 ID（外键关联 data_dict_categories.id，不可为空；与 title 联合唯一） */
  @Column({ name: 'category_id', type: 'uuid' })
  categoryId: string;

  /** 所属分类实体（存在字典项时禁止直接删除分类，ON DELETE RESTRICT） */
  @ManyToOne(() => DataDictCategoryEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category: Relation<DataDictCategoryEntity>;

  /** 字典项标题（最大 200 字符，写入前去除首尾空格；同一分类内唯一） */
  @Column({ type: 'varchar', length: 200 })
  title: string;

  /** 参数值（纯文本 text，默认空字符串 ''；支持 ILIKE 模糊检索） */
  @Column({ type: 'text', default: '' })
  value: string;

  /** 备注说明（纯文本 text，默认空字符串 ''；支持 ILIKE 模糊检索） */
  @Column({ type: 'text', default: '' })
  remark: string;

  /** 排序权重（整数，默认 0；数值越小越靠前） */
  @Column({ name: 'sort_order', type: 'integer', default: 0 })
  sortOrder: number;

  /** 是否启用（布尔值，默认 true；true 表示启用，false 表示停用） */
  @Index('idx_data_dict_items_is_enabled')
  @Column({ name: 'is_enabled', type: 'boolean', default: true })
  isEnabled: boolean;

  /** 创建人用户 ID（外键关联 users.id，可空；关联用户被删除时置空） */
  @Index('idx_data_dict_items_created_by')
  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  /** 创建人用户实体（删除用户时保留字典项记录并将外键置空，ON DELETE SET NULL） */
  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: Relation<UserEntity | null>;

  /** 最后编辑人用户 ID（外键关联 users.id，可空；关联用户被删除时置空） */
  @Index('idx_data_dict_items_updated_by')
  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy: string | null;

  /** 最后编辑人用户实体（删除用户时保留字典项记录并将外键置空，ON DELETE SET NULL） */
  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updater: Relation<UserEntity | null>;
}
