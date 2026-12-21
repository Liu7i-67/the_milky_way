import {
  LayoutDashboard,
  BarChart3,
  FolderKanban,
  CheckSquare,
  FileText,
  Users,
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

/** 系统功能模块本地兜底菜单配置（突出大尺寸渐变图标与简洁说明） */
export const SYSTEM_MODULES: SystemModule[] = [
  {
    id: 'dashboard',
    name: '工作台',
    description: '家庭动态与快捷入口',
    icon: LayoutDashboard,
    gradient: 'from-sky-400 to-blue-600',
    glow: 'shadow-sky-500/35',
  },
  {
    id: 'analytics',
    name: '数据分析',
    description: '生活趋势与统计洞察',
    icon: BarChart3,
    gradient: 'from-indigo-400 to-violet-600',
    glow: 'shadow-indigo-500/35',
  },
  {
    id: 'projects',
    name: '项目管理',
    description: '家庭计划与进度看板',
    icon: FolderKanban,
    gradient: 'from-purple-400 to-fuchsia-600',
    glow: 'shadow-purple-500/35',
  },
  {
    id: 'tasks',
    name: '任务清单',
    description: '日常待办与协作分工',
    icon: CheckSquare,
    gradient: 'from-emerald-400 to-teal-600',
    glow: 'shadow-emerald-500/35',
  },
  {
    id: 'docs',
    name: '文档中心',
    description: '备忘录与家庭知识库',
    icon: FileText,
    gradient: 'from-cyan-400 to-sky-600',
    glow: 'shadow-cyan-500/35',
  },
  {
    id: 'team',
    name: '家庭成员',
    description: '成员权限与邀请管理',
    icon: Users,
    gradient: 'from-amber-400 to-orange-600',
    glow: 'shadow-amber-500/35',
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
    id: 'calendar',
    name: '日程日历',
    description: '纪念日与重要安排',
    icon: Calendar,
    gradient: 'from-rose-400 to-pink-600',
    glow: 'shadow-rose-500/35',
  },
  {
    id: 'messages',
    name: '消息通知',
    description: '实时提醒与公告记录',
    icon: MessageSquare,
    gradient: 'from-teal-400 to-cyan-600',
    glow: 'shadow-teal-500/35',
  },
  {
    id: 'cloud',
    name: '云端存储',
    description: '相册附件与共享文件',
    icon: Cloud,
    gradient: 'from-blue-400 to-indigo-600',
    glow: 'shadow-blue-500/35',
  },
  {
    id: 'workflow',
    name: '审批流程',
    description: '申请流转与确认记录',
    icon: GitBranch,
    gradient: 'from-violet-400 to-purple-600',
    glow: 'shadow-violet-500/35',
  },
  {
    id: 'finance',
    name: '财务报表',
    description: '家庭收支与预算总览',
    icon: Wallet,
    gradient: 'from-orange-400 to-red-500',
    glow: 'shadow-orange-500/35',
  },
  {
    id: 'crm',
    name: '联系档案',
    description: '亲友往来与服务记录',
    icon: Briefcase,
    gradient: 'from-sky-500 to-teal-500',
    glow: 'shadow-sky-500/35',
  },
  {
    id: 'assets',
    name: '资产管理',
    description: '物品清单与维护提醒',
    icon: Layers,
    gradient: 'from-pink-400 to-rose-600',
    glow: 'shadow-pink-500/35',
  },
  {
    id: 'security',
    name: '安全审计',
    description: '登录设备与操作日志',
    icon: ShieldCheck,
    gradient: 'from-green-400 to-emerald-600',
    glow: 'shadow-emerald-500/35',
  },
  {
    id: 'openapi',
    name: '开放接口',
    description: 'API 文档与联调状态',
    icon: Cpu,
    gradient: 'from-fuchsia-400 to-indigo-600',
    glow: 'shadow-fuchsia-500/35',
  },
  {
    id: 'settings',
    name: '系统设置',
    description: '主题偏好与个人配置',
    icon: Settings,
    gradient: 'from-slate-500 to-slate-700',
    glow: 'shadow-slate-500/35',
  },
];
