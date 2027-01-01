import {
  LayoutDashboard,
  BarChart3,
  FolderKanban,
  CheckSquare,
  FileText,
  Users,
  Home,
  Shield,
  KeyRound,
  Calendar,
  MessageSquare,
  Cloud,
  GitBranch,
  Wallet,
  Briefcase,
  Layers,
  ShieldCheck,
  Cpu,
  Settings,
  BookOpen,
  Gift,
  Images,
  KeySquare,
} from 'lucide-react';
import type { ComponentType } from 'react';
import type { MenuModuleDTO, SystemModule } from '@/types';

/** Lucide 图标名称 → 组件映射表（供后端菜单接口动态解析） */
export const MODULE_ICON_MAP: Record<string, ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  BarChart3,
  FolderKanban,
  CheckSquare,
  FileText,
  Users,
  Home,
  Shield,
  KeyRound,
  Calendar,
  MessageSquare,
  Cloud,
  GitBranch,
  Wallet,
  Briefcase,
  Layers,
  ShieldCheck,
  Cpu,
  Settings,
  BookOpen,
  Gift,
  Images,
  KeySquare,
};

/** 模块自定义图片图标映射表（优先替代 Lucide 线性图标渲染） */
export const MODULE_CUSTOM_ICON_MAP: Record<string, string> = {
  users: '/icons/menu-users.png',
  families: '/icons/menu-families.png',
  roles: '/icons/menu-roles.png',
  permissions: '/icons/menu-permissions.png',
  data_dict: '/icons/menu-data-dict.png',
  diary: '/icons/menu-diary.png',
  gift_ledger: '/icons/menu-gift-ledger.png',
  password_book: '/icons/menu-password-book.png',
  dev_plan: '/icons/menu-dev-plan.png',
  gallery: '/icons/menu-gallery.png',
};

/** 根据模块 code 解析自定义图片图标地址，未配置时返回 null */
export const resolveModuleImageIcon = (moduleId?: string | null): string | null => {
  if (moduleId && MODULE_CUSTOM_ICON_MAP[moduleId]) {
    return MODULE_CUSTOM_ICON_MAP[moduleId];
  }
  return null;
};

/** 根据后端返回的图标名称解析对应组件，未匹配时回退为 LayoutDashboard */
export const resolveModuleIcon = (
  iconName?: string
): ComponentType<{ className?: string }> => {
  if (iconName && MODULE_ICON_MAP[iconName]) {
    return MODULE_ICON_MAP[iconName];
  }
  return LayoutDashboard;
};

/** 将后端 MenuModuleDTO 转换为前端可渲染的 SystemModule */
export const mapMenuModuleToSystemModule = (dto: MenuModuleDTO): SystemModule => ({
  id: dto.code,
  name: dto.name,
  description: dto.description,
  icon: resolveModuleIcon(dto.icon),
  gradient: dto.gradient || 'from-sky-400 to-blue-600',
  glow: dto.glow || 'shadow-sky-500/35',
});

/** 前端当前已实现对应功能的内置模块 ID 集合 */
export const IMPLEMENTED_MODULE_IDS = new Set<string>([
  'users',
  'families',
  'roles',
  'permissions',
  'data_dict',
  'diary',
  'gift_ledger',
  'password_book',
  'dev_plan',
  'gallery',
]);

/** 判断指定模块是否已在前端实现对应功能 */
export const isModuleImplemented = (moduleId?: string | null): boolean =>
  Boolean(moduleId && IMPLEMENTED_MODULE_IDS.has(moduleId));

/** 系统功能模块本地兜底菜单配置（仅保留已实现对应功能的模块） */
export const SYSTEM_MODULES: SystemModule[] = [
  {
    id: 'users',
    name: '人员管理',
    description: '系统账号查询、创建与状态管理',
    icon: Users,
    gradient: 'from-emerald-500 to-teal-600',
    glow: 'shadow-emerald-500/35',
  },
  {
    id: 'families',
    name: '家庭管理',
    description: '家庭信息、成员、邀请码与设置',
    icon: Home,
    gradient: 'from-orange-500 to-amber-600',
    glow: 'shadow-orange-500/35',
  },
  {
    id: 'roles',
    name: '角色管理',
    description: '业务角色与数据范围配置',
    icon: Shield,
    gradient: 'from-amber-500 to-rose-600',
    glow: 'shadow-amber-500/35',
  },
  {
    id: 'permissions',
    name: '权限管理',
    description: '人员与角色权限分配聚合',
    icon: KeyRound,
    gradient: 'from-indigo-500 to-sky-600',
    glow: 'shadow-indigo-500/35',
  },
  {
    id: 'data_dict',
    name: '数据字典',
    description: '通用数据字典与分类维护',
    icon: BookOpen,
    gradient: 'from-cyan-500 to-blue-600',
    glow: 'shadow-cyan-500/35',
  },
  {
    id: 'diary',
    name: '日记',
    description: '按日历记录个人日常日记',
    icon: Calendar,
    gradient: 'from-sky-400 to-indigo-500',
    glow: 'shadow-sky-500/35',
  },
  {
    id: 'gift_ledger',
    name: '礼记',
    description: '记录家庭人情往来与礼金明细',
    icon: Gift,
    gradient: 'from-rose-400 to-amber-500',
    glow: 'shadow-rose-500/35',
  },
  {
    id: 'password_book',
    name: '密码本',
    description: '安全记录与快捷复制个人账号密码',
    icon: KeySquare,
    gradient: 'from-indigo-500 to-amber-500',
    glow: 'shadow-indigo-500/35',
  },
  {
    id: 'dev_plan',
    name: '开发计划',
    description: '记录、追踪与复制个人开发计划',
    icon: CheckSquare,
    gradient: 'from-violet-500 to-emerald-500',
    glow: 'shadow-violet-500/35',
  },
  {
    id: 'gallery',
    name: '图库',
    description: '图片上传管理、瀑布流浏览与 OCR 内容检索',
    icon: Images,
    gradient: 'from-teal-400 to-amber-500',
    glow: 'shadow-teal-500/35',
  },
];
