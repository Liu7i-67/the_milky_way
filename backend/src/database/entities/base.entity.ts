import {
  CreateDateColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * 通用实体基类
 * 为业务表统一提供 UUID 主键及 UTC 创建/更新时间字段。
 */
export abstract class BaseEntity {
  /** 主键 ID（PostgreSQL gen_random_uuid 生成的 UUID） */
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** 记录创建时间（UTC，timestamptz，插入时自动写入） */
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  /** 记录最后更新时间（UTC，timestamptz，更新时自动维护） */
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
