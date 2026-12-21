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
