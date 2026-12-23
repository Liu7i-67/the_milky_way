import type { ComponentType } from 'react';

// ============================================================================
// 全局类型定义（昼夜模式 / 形变状态 / 水体主题 / 水下生态 / 系统模块 / 认证契约）
// ============================================================================

/** 湖面昼夜光影模式：日间 / 黄昏 / 夜间 */
export type TimeMode = 'day' | 'dusk' | 'night';

/** 主题偏好：auto 表示按用户本地时间自动切换 */
export type ThemePreference = 'auto' | TimeMode;

/** 弹窗形变状态机：湖面游动 / 登录弹窗 / 功能菜单 / 关闭过渡 */
export type MorphState = 'swimming' | 'open' | 'menu' | 'closing';

/** 单条涟漪数据（u/v 为 WebGL 坐标系下的归一化坐标） */
export interface RippleData {
  u: number;
  v: number;
  startTime: number;
  strength: number;
}

/** 小黄鸭游动产生的单枚尾流小涟漪（独立于点击扩散波纹，半径小、衰减快、成串拖尾） */
export interface DuckWakeData {
  u: number;
  v: number;
  startTime: number;
  strength: number;
}

/** WebGL 湖面着色器统一变量（随昼夜模式逐帧平滑插值） */
export interface WaterThemeUniforms {
  deepColor: [number, number, number];
  shallowColor: [number, number, number];
  skyColor: [number, number, number];
  horizonColor: [number, number, number];
  sunColor: [number, number, number];
  sparkleColor: [number, number, number];
  sunDir: [number, number, number];
  causticsStrength: number;
  starStrength: number;
  glitterSharpness: number;
  underwaterVisibility: number;
  underwaterTint: [number, number, number];
  /** 氛围微粒颜色（日间花絮 / 黄昏暖尘 / 夜间萤火虫） */
  particleColor: [number, number, number];
  /** 氛围微粒显隐强度 */
  particleOpacity: number;
}

/** 湖底鹅卵石（nx/ny 为归一化锚点，rx/ry 为像素半径） */
export interface StoneData {
  nx: number;
  ny: number;
  rx: number;
  ry: number;
  rotation: number;
  baseColor: string;
  highlightColor: string;
  shadowColor: string;
  hasMoss: boolean;
}

/** 单片水草叶 */
export interface WeedBlade {
  angleOffset: number;
  length: number;
  width: number;
  phase: number;
  swayAmp: number;
  color: string;
}

/** 成簇水草 */
export interface WeedCluster {
  nx: number;
  ny: number;
  blades: WeedBlade[];
}

/** 游动金鱼 / 锦鲤个体状态 */
export interface GoldfishData {
  x: number;
  y: number;
  angle: number;
  speed: number;
  baseSpeed: number;
  turnSpeed: number;
  size: number;
  phase: number;
  tailFreq: number;
  variant: 'orange' | 'calico' | 'gold';
  boost: number;
}

/** 飘浮莲叶 / 睡莲数据 */
export interface LotusPadData {
  nx: number;
  ny: number;
  radius: number;
  rotation: number;
  phase: number;
  notchAngle: number;
  hasFlower: boolean;
  flowerColor: 'pink' | 'cream';
  /** 微漂移偏移（受涟漪/水流影响） */
  driftX: number;
  driftY: number;
}

/** 上升微气泡 */
export interface BubbleData {
  x: number;
  y: number;
  radius: number;
  speed: number;
  phase: number;
  alpha: number;
}

/** 湖面氛围粒子（花粉 / 暖光尘 / 萤火虫） */
export interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  twinkleSpeed: number;
}

/** 小黄鸭游动物理状态 */
export interface DuckPhysics {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  /** 平滑后的视觉倾斜角度（用于转弯压弯效果） */
  bankAngle: number;
  facingRight: boolean;
  lastWakeTime: number;
  /** 鼠标靠近时轻微兴奋游动 */
  curiosity: number;
}

/** 系统功能模块菜单项 */
export interface SystemModule {
  id: string;
  name: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  gradient: string;
  glow: string;
}

/** 小黄鸭单档昼夜光照配色（SVG 渐变与描边用色） */
export interface DuckLighting {
  crownHighlight: string;
  bodyMid: string;
  bodyShadow: string;
  rimLight: string;
  waterBounce: string;
  aoColor: string;
  billTop: string;
  billMid: string;
  billDark: string;
  eyeReflect: string;
  meniscusColor: string;
}

/** 昼夜三档小黄鸭光照表 */
export type DuckLightingTable = Record<TimeMode, DuckLighting>;

// ============================================================================
// 后端认证接口契约（严格对齐 backend/src/auth & users/users.mapper & families/families.mapper）
// ============================================================================

export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'disabled';
export type FamilyRole = 'owner' | 'admin' | 'member';
export type IdentityProvider = 'wechat_miniapp';

export interface UserInfo {
  id: string;
  username: string;
  nickname: string;
  avatar: string | null;
  email: string | null;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserIdentityInfo {
  provider: IdentityProvider;
  unionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FamilySummary {
  id: string;
  name: string;
  avatar: string | null;
  description: string | null;
  myRole: FamilyRole;
  myAlias: string | null;
  memberCount: number;
  lastAccessAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TokenPairResponse {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
}

export interface AuthSessionResponse extends TokenPairResponse {
  user: UserInfo;
  families: FamilySummary[];
}

export interface AuthMeResponse {
  user: UserInfo;
  identities: UserIdentityInfo[];
  families: FamilySummary[];
}

export interface LoginPayload {
  username: string;
  password: string;
}

export interface HealthResponse {
  status: string;
  timestamp: string;
}

export interface ApiErrorBody {
  statusCode: number;
  error: string;
  message: string;
  requestId?: string;
  path?: string;
  timestamp?: string;
}

// ============================================================================
// RBAC 角色管理、权限管理与最近访问拓展坞契约
// ============================================================================

/** 数据权限级别：self 我创建的 | all 全部 */
export type DataScope = 'self' | 'all';

/** 单个功能模块下可配置的操作级权限定义 */
export interface ModuleActionDefinition {
  code: string;
  label: string;
  description?: string;
}

/** 权限动作类型（兼容基础动作与任意模块细粒度操作编码） */
export type PermissionAction = 'view' | 'create' | 'update' | 'delete' | (string & {});

/** 单个菜单模块的生效权限 */
export interface EffectiveModulePermission {
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  /** 生效的细粒度操作级权限编码列表 */
  actions: string[];
}

/** 菜单功能模块（后端返回） */
export interface MenuModuleDTO {
  id: string;
  code: string;
  name: string;
  description: string;
  icon: string;
  gradient: string;
  glow: string;
  sortOrder: number;
  isEnabled: boolean;
  isSystem: boolean;
  /** 该模块支持配置的操作级权限列表 */
  availableActions: ModuleActionDefinition[];
}

/** 单条模块权限配置项 */
export interface ModulePermissionItem {
  moduleCode: string;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  /** 已勾选的细粒度操作级权限编码列表 */
  actions: string[];
}

/** 最近访问的功能模块记录 */
export interface RecentModuleAccessDTO {
  moduleCode: string;
  visitedAt: string;
  visitCount: number;
  module: MenuModuleDTO;
}

/** 角色简要信息 */
export interface RoleBriefDTO {
  id: string;
  code: string;
  name: string;
  dataScope: DataScope;
  isSystem: boolean;
}

/** 登录后拉取的当前用户菜单与权限上下文 */
export interface UserAccessContext {
  userId: string;
  username: string;
  nickname: string;
  role: UserRole;
  accountType: 'super_admin' | 'user';
  isSuperAdmin: boolean;
  dataScope: DataScope;
  roles: RoleBriefDTO[];
  menus: MenuModuleDTO[];
  permissions: Record<string, EffectiveModulePermission>;
  recentModules: RecentModuleAccessDTO[];
}

/** 角色完整对象（角色管理列表） */
export interface RoleDTO {
  id: string;
  code: string;
  name: string;
  description: string | null;
  dataScope: DataScope;
  isSystem: boolean;
  isEnabled: boolean;
  /** 是否为默认角色（新建普通人员未显式指定角色时自动绑定） */
  isDefault: boolean;
  createdBy: string | null;
  memberCount: number;
  permissions: ModulePermissionItem[];
  createdAt: string;
  updatedAt: string;
}

/** 人员权限列表项 */
export interface RbacUserSummary {
  id: string;
  username: string;
  nickname: string;
  role: UserRole;
  accountType: 'super_admin' | 'user';
  isSuperAdmin: boolean;
  status: UserStatus;
  roles: RoleBriefDTO[];
  directDataScope: DataScope | null;
  effectiveDataScope: DataScope;
  directPermissions: ModulePermissionItem[];
  effectivePermissions: Record<string, EffectiveModulePermission>;
}

export interface CreateRolePayload {
  code: string;
  name: string;
  description?: string | null;
  dataScope: DataScope;
  isEnabled?: boolean;
  isDefault?: boolean;
}

export interface UpdateRolePayload {
  name?: string;
  description?: string | null;
  dataScope?: DataScope;
  isEnabled?: boolean;
  isDefault?: boolean;
}

export interface SetUserAccessPayload {
  roleIds?: string[];
  directDataScope?: DataScope | null;
  directPermissions?: ModulePermissionItem[];
}
