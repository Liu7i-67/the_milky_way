/**
 * 系统内置菜单功能模块种子定义
 * 仅保留当前已实现对应功能的 4 个内置模块（人员管理、家庭管理、角色管理与权限管理）。
 */
export interface SeedMenuModule {
  code: string;
  name: string;
  description: string;
  icon: string;
  gradient: string;
  glow: string;
  sortOrder: number;
  isSystem: boolean;
}

export const SEED_MENU_MODULES: SeedMenuModule[] = [
  {
    code: 'users',
    name: '人员管理',
    description: '系统账号查询、创建与状态管理',
    icon: 'Users',
    gradient: 'from-emerald-500 to-teal-600',
    glow: 'shadow-emerald-500/35',
    sortOrder: 60,
    isSystem: true,
  },
  {
    code: 'families',
    name: '家庭管理',
    description: '家庭信息、成员、邀请码与设置',
    icon: 'Home',
    gradient: 'from-orange-500 to-amber-600',
    glow: 'shadow-orange-500/35',
    sortOrder: 62,
    isSystem: true,
  },
  {
    code: 'roles',
    name: '角色管理',
    description: '业务角色与数据范围配置',
    icon: 'Shield',
    gradient: 'from-amber-500 to-rose-600',
    glow: 'shadow-amber-500/35',
    sortOrder: 65,
    isSystem: true,
  },
  {
    code: 'permissions',
    name: '权限管理',
    description: '人员与角色权限分配聚合',
    icon: 'KeyRound',
    gradient: 'from-indigo-500 to-sky-600',
    glow: 'shadow-indigo-500/35',
    sortOrder: 68,
    isSystem: true,
  },
];
