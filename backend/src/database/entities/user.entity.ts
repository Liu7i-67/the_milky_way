import { Column, Entity, Index, OneToMany, type Relation } from 'typeorm';
import type { UserRole, UserStatus } from '../../common/types/domain.types.js';
import { BaseEntity } from './base.entity.js';
import { UserIdentityEntity } from './user-identity.entity.js';
import { UserPreferenceEntity } from './user-preference.entity.js';
import { FamilyMemberEntity } from './family-member.entity.js';

/**
 * 用户账号实体（表：users）
 * 存储系统账号的基础资料、登录凭证、全局角色及账号状态。
 */
@Entity('users')
export class UserEntity extends BaseEntity {
  /** 登录用户名（全局唯一，存储前统一 trim 并转为小写） */
  @Index('idx_users_username', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  username: string;

  /** 用户显示昵称，默认「银河用户」 */
  @Column({ type: 'varchar', length: 64, default: '银河用户' })
  nickname: string;

  /** 用户头像 URL 或对象存储路径，可为空 */
  @Column({ type: 'varchar', length: 512, nullable: true })
  avatar: string | null;

  /** 绑定邮箱（非空时全局唯一，用于资料展示及后续邮箱登录/找回扩展） */
  @Index('idx_users_email', { unique: true, where: '"email" IS NOT NULL' })
  @Column({ type: 'varchar', length: 255, nullable: true })
  email: string | null;

  /** 绑定手机号（非空时全局唯一，用于资料展示及后续短信登录扩展） */
  @Index('idx_users_phone', { unique: true, where: '"phone" IS NOT NULL' })
  @Column({ type: 'varchar', length: 32, nullable: true })
  phone: string | null;

  /** 密码哈希（scrypt 格式；纯第三方登录账号可为空；默认查询不返回该字段） */
  @Column({
    name: 'password_hash',
    type: 'varchar',
    length: 255,
    nullable: true,
    select: false,
  })
  passwordHash: string | null;

  /** 系统级角色：'user' 普通用户 | 'admin' 系统管理员，默认 'user' */
  @Column({ type: 'varchar', length: 16, default: 'user' })
  role: UserRole;

  /** 账号状态：'active' 正常启用 | 'disabled' 已禁用（禁用后无法登录且既有令牌失效），默认 'active' */
  @Column({ type: 'varchar', length: 16, default: 'active' })
  status: UserStatus;

  /** 最近一次成功登录时间（UTC），尚未登录时为空 */
  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;

  /** 关联的第三方登录身份列表（一对多） */
  @OneToMany(() => UserIdentityEntity, (identity) => identity.user)
  identities: Relation<UserIdentityEntity[]>;

  /** 关联的个人偏好设置列表（一对多） */
  @OneToMany(() => UserPreferenceEntity, (pref) => pref.user)
  preferences: Relation<UserPreferenceEntity[]>;

  /** 关联的家庭成员关系列表（一对多，表示该用户加入的所有家庭） */
  @OneToMany(() => FamilyMemberEntity, (member) => member.user)
  memberships: Relation<FamilyMemberEntity[]>;
}
