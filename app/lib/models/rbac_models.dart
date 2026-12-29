/// 单个功能模块下可配置的操作级权限定义
class ModuleActionDefinition {
  final String code;
  final String label;
  final String? description;

  const ModuleActionDefinition({
    required this.code,
    required this.label,
    this.description,
  });

  factory ModuleActionDefinition.fromJson(Map<String, dynamic> json) =>
      ModuleActionDefinition(
        code: json['code']?.toString() ?? '',
        label: json['label']?.toString() ?? '',
        description: json['description']?.toString(),
      );
}

/// 单个菜单模块的生效权限
class EffectiveModulePermission {
  final bool canView;
  final bool canCreate;
  final bool canUpdate;
  final bool canDelete;
  final List<String> actions;

  const EffectiveModulePermission({
    required this.canView,
    required this.canCreate,
    required this.canUpdate,
    required this.canDelete,
    required this.actions,
  });

  factory EffectiveModulePermission.fromJson(Map<String, dynamic> json) =>
      EffectiveModulePermission(
        canView: json['canView'] == true,
        canCreate: json['canCreate'] == true,
        canUpdate: json['canUpdate'] == true,
        canDelete: json['canDelete'] == true,
        actions: (json['actions'] as List<dynamic>? ?? const [])
            .map((e) => e.toString())
            .toList(),
      );
}

/// 菜单功能模块 DTO
class MenuModuleDTO {
  final String id;
  final String code;
  final String name;
  final String description;
  final String icon;
  final String gradient;
  final int sortOrder;
  final bool isEnabled;
  final bool isSystem;
  final List<ModuleActionDefinition> availableActions;

  const MenuModuleDTO({
    required this.id,
    required this.code,
    required this.name,
    required this.description,
    required this.icon,
    required this.gradient,
    required this.sortOrder,
    required this.isEnabled,
    required this.isSystem,
    required this.availableActions,
  });

  factory MenuModuleDTO.fromJson(Map<String, dynamic> json) => MenuModuleDTO(
        id: json['id']?.toString() ?? '',
        code: json['code']?.toString() ?? '',
        name: json['name']?.toString() ?? '',
        description: json['description']?.toString() ?? '',
        icon: json['icon']?.toString() ?? 'LayoutDashboard',
        gradient: json['gradient']?.toString() ?? '',
        sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
        isEnabled: json['isEnabled'] != false,
        isSystem: json['isSystem'] == true,
        availableActions:
            (json['availableActions'] as List<dynamic>? ?? const [])
                .map((e) => ModuleActionDefinition.fromJson(
                    (e as Map).cast<String, dynamic>()))
                .toList(),
      );
}

/// 单条模块权限配置项（用于保存角色/人员权限）
class ModulePermissionItem {
  final String moduleCode;
  final bool canView;
  final bool canCreate;
  final bool canUpdate;
  final bool canDelete;
  final List<String> actions;

  const ModulePermissionItem({
    required this.moduleCode,
    required this.canView,
    this.canCreate = false,
    this.canUpdate = false,
    this.canDelete = false,
    this.actions = const [],
  });

  Map<String, dynamic> toJson() => {
        'moduleCode': moduleCode,
        'canView': canView,
        'canCreate': canCreate,
        'canUpdate': canUpdate,
        'canDelete': canDelete,
        'actions': actions,
      };

  ModulePermissionItem copyWith({
    bool? canView,
    bool? canCreate,
    bool? canUpdate,
    bool? canDelete,
    List<String>? actions,
  }) =>
      ModulePermissionItem(
        moduleCode: moduleCode,
        canView: canView ?? this.canView,
        canCreate: canCreate ?? this.canCreate,
        canUpdate: canUpdate ?? this.canUpdate,
        canDelete: canDelete ?? this.canDelete,
        actions: actions ?? this.actions,
      );

  factory ModulePermissionItem.fromJson(Map<String, dynamic> json) =>
      ModulePermissionItem(
        moduleCode: json['moduleCode']?.toString() ?? '',
        canView: json['canView'] == true,
        canCreate: json['canCreate'] == true,
        canUpdate: json['canUpdate'] == true,
        canDelete: json['canDelete'] == true,
        actions: (json['actions'] as List<dynamic>? ?? const [])
            .map((e) => e.toString())
            .toList(),
      );
}

/// 最近访问的功能模块记录
class RecentModuleAccessDTO {
  final String moduleCode;
  final String visitedAt;
  final int visitCount;
  final MenuModuleDTO module;

  const RecentModuleAccessDTO({
    required this.moduleCode,
    required this.visitedAt,
    required this.visitCount,
    required this.module,
  });

  factory RecentModuleAccessDTO.fromJson(Map<String, dynamic> json) =>
      RecentModuleAccessDTO(
        moduleCode: json['moduleCode']?.toString() ?? '',
        visitedAt: json['visitedAt']?.toString() ?? '',
        visitCount: (json['visitCount'] as num?)?.toInt() ?? 0,
        module:
            MenuModuleDTO.fromJson((json['module'] as Map).cast<String, dynamic>()),
      );
}

/// 角色简要信息
class RoleBriefDTO {
  final String id;
  final String code;
  final String name;
  final String dataScope; // 'self' | 'all'
  final bool isSystem;

  const RoleBriefDTO({
    required this.id,
    required this.code,
    required this.name,
    required this.dataScope,
    required this.isSystem,
  });

  factory RoleBriefDTO.fromJson(Map<String, dynamic> json) => RoleBriefDTO(
        id: json['id']?.toString() ?? '',
        code: json['code']?.toString() ?? '',
        name: json['name']?.toString() ?? '',
        dataScope: json['dataScope']?.toString() ?? 'self',
        isSystem: json['isSystem'] == true,
      );
}

/// 当前登录用户的菜单、操作权限与数据权限上下文
class UserAccessContext {
  final String userId;
  final String username;
  final String nickname;
  final String role;
  final String accountType;
  final bool isSuperAdmin;
  final String dataScope; // 'self' | 'all'
  final List<RoleBriefDTO> roles;
  final List<MenuModuleDTO> menus;
  final Map<String, EffectiveModulePermission> permissions;
  final List<RecentModuleAccessDTO> recentModules;

  const UserAccessContext({
    required this.userId,
    required this.username,
    required this.nickname,
    required this.role,
    required this.accountType,
    required this.isSuperAdmin,
    required this.dataScope,
    required this.roles,
    required this.menus,
    required this.permissions,
    required this.recentModules,
  });

  UserAccessContext copyWith({List<RecentModuleAccessDTO>? recentModules}) =>
      UserAccessContext(
        userId: userId,
        username: username,
        nickname: nickname,
        role: role,
        accountType: accountType,
        isSuperAdmin: isSuperAdmin,
        dataScope: dataScope,
        roles: roles,
        menus: menus,
        permissions: permissions,
        recentModules: recentModules ?? this.recentModules,
      );

  factory UserAccessContext.fromJson(Map<String, dynamic> json) {
    final permRaw = (json['permissions'] as Map?)?.cast<String, dynamic>() ?? {};
    final permissions = permRaw.map(
      (k, v) => MapEntry(
        k,
        EffectiveModulePermission.fromJson((v as Map).cast<String, dynamic>()),
      ),
    );
    return UserAccessContext(
      userId: json['userId']?.toString() ?? '',
      username: json['username']?.toString() ?? '',
      nickname: json['nickname']?.toString() ?? '',
      role: json['role']?.toString() ?? 'user',
      accountType: json['accountType']?.toString() ?? 'user',
      isSuperAdmin: json['isSuperAdmin'] == true,
      dataScope: json['dataScope']?.toString() ?? 'self',
      roles: (json['roles'] as List<dynamic>? ?? const [])
          .map((e) => RoleBriefDTO.fromJson((e as Map).cast<String, dynamic>()))
          .toList(),
      menus: (json['menus'] as List<dynamic>? ?? const [])
          .map((e) => MenuModuleDTO.fromJson((e as Map).cast<String, dynamic>()))
          .toList(),
      permissions: permissions,
      recentModules: (json['recentModules'] as List<dynamic>? ?? const [])
          .map((e) => RecentModuleAccessDTO.fromJson(
              (e as Map).cast<String, dynamic>()))
          .toList(),
    );
  }
}

/// 角色完整对象
class RoleDTO {
  final String id;
  final String code;
  final String name;
  final String? description;
  final String dataScope; // 'self' | 'all'
  final bool isSystem;
  final bool isEnabled;
  final bool isDefault;
  final String? createdBy;
  final int memberCount;
  final List<ModulePermissionItem> permissions;
  final String createdAt;
  final String updatedAt;

  const RoleDTO({
    required this.id,
    required this.code,
    required this.name,
    this.description,
    required this.dataScope,
    required this.isSystem,
    required this.isEnabled,
    required this.isDefault,
    this.createdBy,
    required this.memberCount,
    required this.permissions,
    required this.createdAt,
    required this.updatedAt,
  });

  factory RoleDTO.fromJson(Map<String, dynamic> json) => RoleDTO(
        id: json['id']?.toString() ?? '',
        code: json['code']?.toString() ?? '',
        name: json['name']?.toString() ?? '',
        description: json['description']?.toString(),
        dataScope: json['dataScope']?.toString() ?? 'self',
        isSystem: json['isSystem'] == true,
        isEnabled: json['isEnabled'] != false,
        isDefault: json['isDefault'] == true,
        createdBy: json['createdBy']?.toString(),
        memberCount: (json['memberCount'] as num?)?.toInt() ?? 0,
        permissions: (json['permissions'] as List<dynamic>? ?? const [])
            .map((e) => ModulePermissionItem.fromJson(
                (e as Map).cast<String, dynamic>()))
            .toList(),
        createdAt: json['createdAt']?.toString() ?? '',
        updatedAt: json['updatedAt']?.toString() ?? '',
      );
}

/// 人员权限聚合摘要
class RbacUserSummary {
  final String id;
  final String username;
  final String nickname;
  final String role;
  final String accountType;
  final bool isSuperAdmin;
  final String status;
  final List<RoleBriefDTO> roles;
  final String? directDataScope;
  final String effectiveDataScope;
  final List<ModulePermissionItem> directPermissions;
  final Map<String, EffectiveModulePermission> effectivePermissions;

  const RbacUserSummary({
    required this.id,
    required this.username,
    required this.nickname,
    required this.role,
    required this.accountType,
    required this.isSuperAdmin,
    required this.status,
    required this.roles,
    this.directDataScope,
    required this.effectiveDataScope,
    required this.directPermissions,
    required this.effectivePermissions,
  });

  String get displayName => nickname.isNotEmpty ? nickname : username;

  factory RbacUserSummary.fromJson(Map<String, dynamic> json) {
    final effRaw =
        (json['effectivePermissions'] as Map?)?.cast<String, dynamic>() ?? {};
    final effectivePermissions = effRaw.map(
      (k, v) => MapEntry(
        k,
        EffectiveModulePermission.fromJson((v as Map).cast<String, dynamic>()),
      ),
    );
    return RbacUserSummary(
      id: json['id']?.toString() ?? '',
      username: json['username']?.toString() ?? '',
      nickname: json['nickname']?.toString() ?? '',
      role: json['role']?.toString() ?? 'user',
      accountType: json['accountType']?.toString() ?? 'user',
      isSuperAdmin: json['isSuperAdmin'] == true,
      status: json['status']?.toString() ?? 'active',
      roles: (json['roles'] as List<dynamic>? ?? const [])
          .map((e) => RoleBriefDTO.fromJson((e as Map).cast<String, dynamic>()))
          .toList(),
      directDataScope: json['directDataScope']?.toString(),
      effectiveDataScope: json['effectiveDataScope']?.toString() ?? 'self',
      directPermissions: (json['directPermissions'] as List<dynamic>? ?? const [])
          .map((e) => ModulePermissionItem.fromJson(
              (e as Map).cast<String, dynamic>()))
          .toList(),
      effectivePermissions: effectivePermissions,
    );
  }
}
