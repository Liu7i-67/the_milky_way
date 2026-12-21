import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './base.entity.js';

/**
 * 系统菜单功能模块实体（表：menu_modules）
 * 维护系统菜单项的编码、展示名称、图标、排序与启用状态，作为权限控制的最小资源单元。
 */
@Entity('menu_modules')
export class MenuModuleEntity extends BaseEntity {
  /** 模块唯一编码（如 dashboard、roles、permissions、team 等） */
  @Index('idx_menu_modules_code', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  code: string;

  /** 模块中文显示名称 */
  @Column({ type: 'varchar', length: 64 })
  name: string;

  /** 模块功能简述 */
  @Column({ type: 'varchar', length: 255, default: '' })
  description: string;

  /** 前端对应的 Lucide 图标名称（如 LayoutDashboard、Shield、KeyRound） */
  @Column({ type: 'varchar', length: 64, default: 'LayoutDashboard' })
  icon: string;

  /** 图标卡片背景渐变 Tailwind 类名 */
  @Column({ type: 'varchar', length: 128, default: 'from-sky-400 to-blue-600' })
  gradient: string;

  /** 图标卡片阴影光晕 Tailwind 类名 */
  @Column({ type: 'varchar', length: 128, default: 'shadow-sky-500/35' })
  glow: string;

  /** 菜单展示顺序（数值越小越靠前） */
  @Column({ name: 'sort_order', type: 'integer', default: 0 })
  sortOrder: number;

  /** 是否启用该菜单模块（禁用后前端与权限接口均不返回） */
  @Column({ name: 'is_enabled', type: 'boolean', default: true })
  isEnabled: boolean;

  /** 是否为系统内置模块（内置模块受保护，不建议删除） */
  @Column({ name: 'is_system', type: 'boolean', default: false })
  isSystem: boolean;
}
