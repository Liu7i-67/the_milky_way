import '../core/network/api_client.dart';
import '../models/rbac_models.dart';

/// RBAC 角色、权限与最近访问模块 API 封装
class RbacApi {
  const RbacApi._();

  static final ApiClient _client = ApiClient.instance;

  /// 拉取当前登录用户的菜单、操作权限、数据权限与最近访问记录
  static Future<UserAccessContext> fetchMyAccess() async {
    final res = await _client.getMap('/api/v1/auth/access', auth: true);
    return UserAccessContext.fromJson(res);
  }

  /// 上报模块访问记录并返回最新 3 条最近访问模块
  static Future<List<RecentModuleAccessDTO>> recordMenuAccess(
    String moduleCode,
  ) async {
    final res = await _client.request(
      '/api/v1/menus/access',
      method: 'POST',
      auth: true,
      body: {'moduleCode': moduleCode},
    );
    return (res as List<dynamic>)
        .map((e) =>
            RecentModuleAccessDTO.fromJson((e as Map).cast<String, dynamic>()))
        .toList();
  }

  /// 获取全部启用菜单功能模块（供权限矩阵配置）
  static Future<List<MenuModuleDTO>> fetchAllMenuModules() async {
    final res = await _client.getList('/api/v1/rbac/modules', auth: true);
    return res
        .map((e) => MenuModuleDTO.fromJson((e as Map).cast<String, dynamic>()))
        .toList();
  }

  /// 查询角色列表
  static Future<List<RoleDTO>> fetchRoles() async {
    final res = await _client.getList('/api/v1/rbac/roles', auth: true);
    return res
        .map((e) => RoleDTO.fromJson((e as Map).cast<String, dynamic>()))
        .toList();
  }

  /// 创建业务角色
  static Future<RoleDTO> createRole({
    required String code,
    required String name,
    String? description,
    required String dataScope,
    bool isEnabled = true,
    bool isDefault = false,
  }) async {
    final res = await _client.request(
      '/api/v1/rbac/roles',
      method: 'POST',
      auth: true,
      body: {
        'code': code.trim(),
        'name': name.trim(),
        'description': (description == null || description.trim().isEmpty)
            ? null
            : description.trim(),
        'dataScope': dataScope,
        'isEnabled': isEnabled,
        'isDefault': isDefault,
      },
    );
    return RoleDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 更新业务角色
  static Future<RoleDTO> updateRole(
    String roleId, {
    String? name,
    String? description,
    String? dataScope,
    bool? isEnabled,
    bool? isDefault,
  }) async {
    final body = <String, dynamic>{};
    if (name != null) body['name'] = name.trim();
    if (description != null) {
      body['description'] =
          description.trim().isEmpty ? null : description.trim();
    }
    if (dataScope != null) body['dataScope'] = dataScope;
    if (isEnabled != null) body['isEnabled'] = isEnabled;
    if (isDefault != null) body['isDefault'] = isDefault;
    final res = await _client.request(
      '/api/v1/rbac/roles/$roleId',
      method: 'PATCH',
      auth: true,
      body: body,
    );
    return RoleDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 删除业务角色
  static Future<void> deleteRole(String roleId) async {
    await _client.request(
      '/api/v1/rbac/roles/$roleId',
      method: 'DELETE',
      auth: true,
    );
  }

  /// 保存角色模块权限配置
  static Future<List<ModulePermissionItem>> saveRolePermissions(
    String roleId,
    List<ModulePermissionItem> permissions,
  ) async {
    final res = await _client.request(
      '/api/v1/rbac/roles/$roleId/permissions',
      method: 'PUT',
      auth: true,
      body: {
        'permissions': permissions.map((e) => e.toJson()).toList(),
      },
    );
    return (res as List<dynamic>)
        .map((e) =>
            ModulePermissionItem.fromJson((e as Map).cast<String, dynamic>()))
        .toList();
  }

  /// 查询人员聚合权限列表
  static Future<List<RbacUserSummary>> fetchRbacUsers() async {
    final res = await _client.getList('/api/v1/rbac/users', auth: true);
    return res
        .map(
            (e) => RbacUserSummary.fromJson((e as Map).cast<String, dynamic>()))
        .toList();
  }

  /// 保存普通用户的关联角色、直授数据权限与直授菜单权限
  static Future<RbacUserSummary> saveUserAccess(
    String userId, {
    List<String>? roleIds,
    String? directDataScope,
    bool includeDirectDataScope = true,
    List<ModulePermissionItem>? directPermissions,
  }) async {
    final body = <String, dynamic>{};
    if (roleIds != null) body['roleIds'] = roleIds;
    if (includeDirectDataScope) body['directDataScope'] = directDataScope;
    if (directPermissions != null) {
      body['directPermissions'] =
          directPermissions.map((e) => e.toJson()).toList();
    }
    final res = await _client.request(
      '/api/v1/rbac/users/$userId/access',
      method: 'PUT',
      auth: true,
      body: body,
    );
    return RbacUserSummary.fromJson((res as Map).cast<String, dynamic>());
  }
}
