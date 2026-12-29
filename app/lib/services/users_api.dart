import '../core/network/api_client.dart';
import '../models/auth_models.dart';
import '../models/management_models.dart';

/// 人员管理 API 封装（对应后端 /api/v1/users）
class UsersApi {
  const UsersApi._();

  static final ApiClient _client = ApiClient.instance;

  /// 分页查询系统人员列表（游标分页）
  static Future<CursorPage<UserInfo>> fetchUsers({
    int limit = 20,
    String? cursor,
    String? status,
    String? role,
    String? search,
  }) async {
    final query = <String, String>{'limit': limit.toString()};
    if (cursor != null && cursor.isNotEmpty) query['cursor'] = cursor;
    if (status != null && status.isNotEmpty) query['status'] = status;
    if (role != null && role.isNotEmpty) query['role'] = role;
    if (search != null && search.trim().isNotEmpty) {
      query['search'] = search.trim();
    }
    final res = await _client.getMap('/api/v1/users', query: query, auth: true);
    final items = (res['items'] as List<dynamic>? ?? const [])
        .map((e) => UserInfo.fromJson((e as Map).cast<String, dynamic>()))
        .toList();
    return CursorPage(
      items: items,
      nextCursor: res['nextCursor']?.toString(),
    );
  }

  /// 管理员新建普通用户账号
  static Future<UserInfo> createUser({
    required String username,
    required String password,
    String? nickname,
    String? email,
    String? phone,
    String status = 'active',
    List<String>? roleIds,
  }) async {
    final body = <String, dynamic>{
      'username': username.trim(),
      'password': password,
      'role': 'user',
      'status': status,
    };
    if (nickname != null && nickname.trim().isNotEmpty) {
      body['nickname'] = nickname.trim();
    }
    if (email != null) {
      body['email'] = email.trim().isEmpty ? null : email.trim();
    }
    if (phone != null) {
      body['phone'] = phone.trim().isEmpty ? null : phone.trim();
    }
    if (roleIds != null) {
      body['roleIds'] = roleIds;
    }
    final res = await _client.request(
      '/api/v1/users',
      method: 'POST',
      auth: true,
      body: body,
    );
    return UserInfo.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 管理员更新人员资料、启停状态或角色绑定
  static Future<UserInfo> updateUser(
    String userId, {
    String? nickname,
    String? email,
    String? phone,
    String? status,
    List<String>? roleIds,
  }) async {
    final body = <String, dynamic>{};
    if (nickname != null) body['nickname'] = nickname.trim();
    if (email != null) {
      body['email'] = email.trim().isEmpty ? null : email.trim();
    }
    if (phone != null) {
      body['phone'] = phone.trim().isEmpty ? null : phone.trim();
    }
    if (status != null) body['status'] = status;
    if (roleIds != null) body['roleIds'] = roleIds;
    final res = await _client.request(
      '/api/v1/users/$userId',
      method: 'PATCH',
      auth: true,
      body: body,
    );
    return UserInfo.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 管理员重置指定人员密码
  static Future<void> resetPassword(String userId, String newPassword) async {
    await _client.request(
      '/api/v1/users/$userId/reset-password',
      method: 'POST',
      auth: true,
      body: {'newPassword': newPassword},
    );
  }
}
