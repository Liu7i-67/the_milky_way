import 'package:flutter/material.dart';
import '../../models/rbac_models.dart';

/// 功能模块本地元数据注册表（图标资源、兜底列表、与管理端一一对应）
class ModuleRegistry {
  const ModuleRegistry._();

  /// 已实现的功能模块编码集合
  static const Set<String> implementedCodes = {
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
  };

  /// 模块自定义 PNG 图标资源映射
  static const Map<String, String> customAssetMap = {
    'users': 'assets/icons/menu-users.png',
    'families': 'assets/icons/menu-families.png',
    'roles': 'assets/icons/menu-roles.png',
    'permissions': 'assets/icons/menu-permissions.png',
    'data_dict': 'assets/icons/menu-data-dict.png',
    'diary': 'assets/icons/menu-diary.png',
    'gift_ledger': 'assets/icons/menu-gift-ledger.png',
    'password_book': 'assets/icons/menu-password-book.png',
    'dev_plan': 'assets/icons/menu-dev-plan.png',
    'gallery': 'assets/icons/menu-gallery.png',
  };

  /// 超级管理员权限加载瞬间的内置模块兜底列表
  static const List<MenuModuleDTO> fallbackModules = [
    MenuModuleDTO(
      id: 'users',
      code: 'users',
      name: '人员管理',
      description: '系统账号查询、创建与状态管理',
      icon: 'Users',
      gradient: 'from-emerald-500 to-teal-600',
      sortOrder: 60,
      isEnabled: true,
      isSystem: true,
      availableActions: [],
    ),
    MenuModuleDTO(
      id: 'families',
      code: 'families',
      name: '家庭管理',
      description: '家庭信息、成员、邀请码与设置',
      icon: 'Home',
      gradient: 'from-orange-500 to-amber-600',
      sortOrder: 62,
      isEnabled: true,
      isSystem: true,
      availableActions: [],
    ),
    MenuModuleDTO(
      id: 'roles',
      code: 'roles',
      name: '角色管理',
      description: '业务角色与数据范围配置',
      icon: 'Shield',
      gradient: 'from-amber-500 to-rose-600',
      sortOrder: 65,
      isEnabled: true,
      isSystem: true,
      availableActions: [],
    ),
    MenuModuleDTO(
      id: 'permissions',
      code: 'permissions',
      name: '权限管理',
      description: '人员与角色权限分配聚合',
      icon: 'KeyRound',
      gradient: 'from-indigo-500 to-sky-600',
      sortOrder: 68,
      isEnabled: true,
      isSystem: true,
      availableActions: [],
    ),
    MenuModuleDTO(
      id: 'data_dict',
      code: 'data_dict',
      name: '数据字典',
      description: '通用数据字典与分类维护',
      icon: 'BookOpen',
      gradient: 'from-cyan-500 to-blue-600',
      sortOrder: 70,
      isEnabled: true,
      isSystem: true,
      availableActions: [],
    ),
    MenuModuleDTO(
      id: 'diary',
      code: 'diary',
      name: '日记',
      description: '按日历记录个人日常日记',
      icon: 'Calendar',
      gradient: 'from-sky-400 to-indigo-500',
      sortOrder: 50,
      isEnabled: true,
      isSystem: true,
      availableActions: [],
    ),
    MenuModuleDTO(
      id: 'gift_ledger',
      code: 'gift_ledger',
      name: '礼记',
      description: '记录家庭人情往来与礼金明细',
      icon: 'Gift',
      gradient: 'from-rose-400 to-amber-500',
      sortOrder: 52,
      isEnabled: true,
      isSystem: true,
      availableActions: [],
    ),
    MenuModuleDTO(
      id: 'password_book',
      code: 'password_book',
      name: '密码本',
      description: '安全记录与快捷复制个人账号密码',
      icon: 'KeySquare',
      gradient: 'from-indigo-500 to-amber-500',
      sortOrder: 54,
      isEnabled: true,
      isSystem: true,
      availableActions: [],
    ),
    MenuModuleDTO(
      id: 'dev_plan',
      code: 'dev_plan',
      name: '开发计划',
      description: '记录、追踪与复制个人开发计划',
      icon: 'CheckSquare',
      gradient: 'from-violet-500 to-emerald-500',
      sortOrder: 55,
      isEnabled: true,
      isSystem: true,
      availableActions: [],
    ),
    MenuModuleDTO(
      id: 'gallery',
      code: 'gallery',
      name: '图库',
      description: '瀑布流图片管理、分类、OCR 与云存储',
      icon: 'Images',
      gradient: 'from-teal-400 to-amber-500',
      sortOrder: 54,
      isEnabled: true,
      isSystem: true,
      availableActions: [],
    ),
  ];

  /// 根据模块编码返回对应本地 PNG 资源路径
  static String? assetPathFor(String code) => customAssetMap[code];

  /// 根据图标名称解析 Material 兜底图标
  static IconData iconFor(String? iconName) {
    switch (iconName) {
      case 'Users':
        return Icons.group_rounded;
      case 'Home':
        return Icons.home_rounded;
      case 'Shield':
        return Icons.shield_rounded;
      case 'KeyRound':
        return Icons.vpn_key_rounded;
      case 'BookOpen':
        return Icons.menu_book_rounded;
      case 'Calendar':
        return Icons.calendar_month_rounded;
      case 'Gift':
        return Icons.card_giftcard_rounded;
      case 'KeySquare':
        return Icons.password_rounded;
      case 'CheckSquare':
        return Icons.fact_check_rounded;
      case 'Images':
        return Icons.photo_library_rounded;
      default:
        return Icons.dashboard_rounded;
    }
  }

  /// 根据模块编码返回渐变配色（用于无自定义图标时的兜底）
  static List<Color> gradientFor(String code) {
    switch (code) {
      case 'users':
        return const [Color(0xFF10B981), Color(0xFF0D9488)];
      case 'families':
        return const [Color(0xFFF97316), Color(0xFFD97706)];
      case 'roles':
        return const [Color(0xFFF59E0B), Color(0xFFE11D48)];
      case 'permissions':
        return const [Color(0xFF6366F1), Color(0xFF0284C7)];
      case 'data_dict':
        return const [Color(0xFF06B6D4), Color(0xFF2563EB)];
      case 'diary':
        return const [Color(0xFF38BDF8), Color(0xFF6366F1)];
      case 'gift_ledger':
        return const [Color(0xFFFB7185), Color(0xFFF59E0B)];
      case 'password_book':
        return const [Color(0xFF6366F1), Color(0xFFF59E0B)];
      case 'dev_plan':
        return const [Color(0xFF8B5CF6), Color(0xFF10B981)];
      case 'gallery':
        return const [Color(0xFF2DD4BF), Color(0xFFF59E0B)];
      default:
        return const [Color(0xFF38BDF8), Color(0xFF2563EB)];
    }
  }
}
