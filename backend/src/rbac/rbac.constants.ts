/**
 * 系统内置菜单功能模块种子定义
 * 仅保留当前已实现对应功能的内置模块（人员管理、家庭管理、角色管理、权限管理、数据字典、日记与礼记）。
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

/** 单个模块下可配置的操作级权限定义 */
export interface ModuleActionDefinition {
  /** 操作权限编码（在所属模块内唯一） */
  code: string;
  /** 操作权限中文展示名称 */
  label: string;
  /** 操作权限简要说明（可选） */
  description?: string;
}

/**
 * 各功能模块可配置的操作级权限清单（后端单点事实来源）
 * 前端权限管理界面会直接依据接口返回的 availableActions 动态渲染复选框。
 */
export const MODULE_ACTION_DEFINITIONS: Record<string, ModuleActionDefinition[]> = {
  users: [
    { code: 'create', label: '新建人员' },
    { code: 'update', label: '编辑人员' },
    { code: 'reset_password', label: '重置密码' },
    { code: 'toggle_status', label: '启停账号' },
  ],
  families: [
    { code: 'join_by_code', label: '邀请码加入' },
    { code: 'create', label: '创建家庭' },
    { code: 'add_member', label: '添加成员' },
    { code: 'edit_member', label: '编辑成员' },
    { code: 'edit_family', label: '编辑家庭' },
    { code: 'delete_family', label: '删除家庭' },
    { code: 'remove_member', label: '移除成员' },
    { code: 'transfer_ownership', label: '转让房主' },
    { code: 'create_invitation', label: '生成邀请码' },
    { code: 'revoke_invitation', label: '撤销邀请码' },
    { code: 'create_setting', label: '新增家庭设置' },
    { code: 'edit_setting', label: '编辑家庭设置' },
    { code: 'delete_setting', label: '删除家庭设置' },
  ],
  roles: [
    { code: 'create', label: '新建角色' },
    { code: 'update', label: '编辑角色' },
    { code: 'delete', label: '删除角色' },
  ],
  permissions: [
    { code: 'update', label: '保存权限配置' },
  ],
  data_dict: [
    { code: 'create', label: '新增字典项' },
    { code: 'update', label: '编辑字典项' },
    { code: 'delete', label: '删除字典项' },
    { code: 'toggle_status', label: '启停字典项' },
  ],
  diary: [
    { code: 'create', label: '写日记' },
    { code: 'update', label: '编辑日记' },
    { code: 'delete', label: '删除日记' },
  ],
  gift_ledger: [
    { code: 'create_contact', label: '新建联系人' },
    { code: 'update_contact', label: '编辑联系人' },
    { code: 'delete_contact', label: '删除联系人' },
    { code: 'create_record', label: '新增记录' },
    { code: 'update_record', label: '编辑记录' },
    { code: 'delete_record', label: '删除记录' },
  ],
  gallery: [
    { code: 'upload', label: '上传图片' },
    { code: 'update', label: '编辑备注与分类' },
    { code: 'download', label: '下载图片' },
    { code: 'delete', label: '删除图片' },
  ],
  password_book: [
    { code: 'create', label: '新增密码' },
    { code: 'update', label: '编辑密码' },
    { code: 'delete', label: '删除密码' },
  ],
  dev_plan: [
    { code: 'create', label: '新增计划' },
    { code: 'update', label: '编辑计划' },
    { code: 'delete', label: '删除计划' },
  ],
};

/** 获取指定功能模块允许配置的操作级权限列表 */
export function getModuleActions(moduleCode: string): ModuleActionDefinition[] {
  return MODULE_ACTION_DEFINITIONS[moduleCode] ?? [];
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
  {
    code: 'data_dict',
    name: '数据字典',
    description: '通用数据字典与分类维护',
    icon: 'BookOpen',
    gradient: 'from-cyan-500 to-blue-600',
    glow: 'shadow-cyan-500/35',
    sortOrder: 70,
    isSystem: true,
  },
  {
    code: 'diary',
    name: '日记',
    description: '按日历记录个人日常日记',
    icon: 'Calendar',
    gradient: 'from-sky-400 to-indigo-500',
    glow: 'shadow-sky-500/35',
    sortOrder: 50,
    isSystem: true,
  },
  {
    code: 'gift_ledger',
    name: '礼记',
    description: '记录家庭人情往来与礼金明细',
    icon: 'Gift',
    gradient: 'from-rose-400 to-amber-500',
    glow: 'shadow-rose-500/35',
    sortOrder: 52,
    isSystem: true,
  },
  {
    code: 'password_book',
    name: '密码本',
    description: '安全记录与快捷复制个人账号密码',
    icon: 'KeySquare',
    gradient: 'from-indigo-500 to-amber-500',
    glow: 'shadow-indigo-500/35',
    sortOrder: 54,
    isSystem: true,
  },
  {
    code: 'dev_plan',
    name: '开发计划',
    description: '记录、追踪与复制个人开发计划',
    icon: 'CheckSquare',
    gradient: 'from-violet-500 to-emerald-500',
    glow: 'shadow-violet-500/35',
    sortOrder: 55,
    isSystem: true,
  },
  {
    code: 'gallery',
    name: '图库',
    description: '图片上传管理、瀑布流浏览与 OCR 内容检索',
    icon: 'Images',
    gradient: 'from-teal-400 to-amber-500',
    glow: 'shadow-teal-500/35',
    sortOrder: 56,
    isSystem: true,
  },
];
