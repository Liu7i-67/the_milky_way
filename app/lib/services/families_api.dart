import '../core/network/api_client.dart';
import '../models/auth_models.dart';
import '../models/management_models.dart';

/// 家庭管理 API 封装（对应后端 /api/v1/families）
class FamiliesApi {
  const FamiliesApi._();

  static final ApiClient _client = ApiClient.instance;

  /// 获取当前登录用户所属的全部家庭摘要
  static Future<List<FamilySummary>> fetchMyFamilies() async {
    final res = await _client.getList('/api/v1/families', auth: true);
    return res
        .map((e) => FamilySummary.fromJson((e as Map).cast<String, dynamic>()))
        .toList();
  }

  /// 获取指定家庭详情
  static Future<FamilyDetail> fetchFamilyDetail(String familyId) async {
    final res =
        await _client.getMap('/api/v1/families/$familyId', auth: true);
    return FamilyDetail.fromJson(res);
  }

  /// 创建新家庭
  static Future<FamilyDetail> createFamily({
    required String name,
    String? description,
  }) async {
    final res = await _client.request(
      '/api/v1/families',
      method: 'POST',
      auth: true,
      body: {
        'name': name.trim(),
        if (description != null)
          'description':
              description.trim().isEmpty ? null : description.trim(),
      },
    );
    return FamilyDetail.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 更新家庭信息
  static Future<FamilyDetail> updateFamily(
    String familyId, {
    required String name,
    String? description,
  }) async {
    final res = await _client.request(
      '/api/v1/families/$familyId',
      method: 'PATCH',
      auth: true,
      body: {
        'name': name.trim(),
        'description': (description == null || description.trim().isEmpty)
            ? null
            : description.trim(),
      },
    );
    return FamilyDetail.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 删除指定家庭
  static Future<void> deleteFamily(String familyId) async {
    await _client.request(
      '/api/v1/families/$familyId',
      method: 'DELETE',
      auth: true,
    );
  }

  /// 上报最近访问家庭
  static Future<void> touchFamily(String familyId) async {
    await _client.request(
      '/api/v1/families/$familyId/touch',
      method: 'POST',
      auth: true,
    );
  }

  /// 通过邀请码加入家庭
  static Future<FamilyDetail> joinByCode({
    required String code,
    String? alias,
  }) async {
    final res = await _client.request(
      '/api/v1/families/join',
      method: 'POST',
      auth: true,
      body: {
        'code': code.trim(),
        if (alias != null && alias.trim().isNotEmpty) 'alias': alias.trim(),
      },
    );
    return FamilyDetail.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 查询家庭成员列表
  static Future<List<FamilyMember>> fetchMembers(String familyId) async {
    final res = await _client.getList(
      '/api/v1/families/$familyId/members',
      auth: true,
    );
    return res
        .map((e) => FamilyMember.fromJson((e as Map).cast<String, dynamic>()))
        .toList();
  }

  /// 按用户名查找账号（添加成员前校验）
  static Future<FamilyMemberLookupResult> lookupMember(
    String familyId, {
    String? username,
    String? userId,
  }) async {
    final query = <String, String>{};
    if (username != null && username.trim().isNotEmpty) {
      query['username'] = username.trim().toLowerCase();
    }
    if (userId != null && userId.trim().isNotEmpty) {
      query['userId'] = userId.trim();
    }
    final res = await _client.getMap(
      '/api/v1/families/$familyId/members/lookup',
      query: query,
      auth: true,
    );
    return FamilyMemberLookupResult.fromJson(res);
  }

  /// 直接添加家庭成员
  static Future<FamilyMember> addMember(
    String familyId, {
    String? userId,
    String? username,
    required String role,
    String? alias,
  }) async {
    final res = await _client.request(
      '/api/v1/families/$familyId/members',
      method: 'POST',
      auth: true,
      body: {
        if (userId != null && userId.isNotEmpty) 'userId': userId,
        if (username != null && username.isNotEmpty) 'username': username,
        'role': role,
        if (alias != null && alias.trim().isNotEmpty) 'alias': alias.trim(),
      },
    );
    return FamilyMember.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 更新家庭成员角色或别名
  static Future<FamilyMember> updateMember(
    String familyId,
    String userId, {
    String? role,
    String? alias,
  }) async {
    final res = await _client.request(
      '/api/v1/families/$familyId/members/$userId',
      method: 'PATCH',
      auth: true,
      body: {
        'role': ?role,
        if (alias != null) 'alias': alias.trim().isEmpty ? null : alias.trim(),
      },
    );
    return FamilyMember.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 移除家庭成员
  static Future<void> removeMember(String familyId, String userId) async {
    await _client.request(
      '/api/v1/families/$familyId/members/$userId',
      method: 'DELETE',
      auth: true,
    );
  }

  /// 转让家庭房主身份
  static Future<void> transferOwnership(
    String familyId,
    String newOwnerUserId,
  ) async {
    await _client.request(
      '/api/v1/families/$familyId/transfer-ownership',
      method: 'POST',
      auth: true,
      body: {'newOwnerUserId': newOwnerUserId},
    );
  }

  /// 获取邀请码列表
  static Future<List<FamilyInvitation>> fetchInvitations(
    String familyId,
  ) async {
    final res = await _client.getList(
      '/api/v1/families/$familyId/invitations',
      auth: true,
    );
    return res
        .map((e) =>
            FamilyInvitation.fromJson((e as Map).cast<String, dynamic>()))
        .toList();
  }

  /// 创建邀请码
  static Future<FamilyInvitation> createInvitation(
    String familyId, {
    required String role,
    int? maxUses,
    required int expiresInHours,
  }) async {
    final res = await _client.request(
      '/api/v1/families/$familyId/invitations',
      method: 'POST',
      auth: true,
      body: {
        'role': role,
        'maxUses': maxUses,
        'expiresInHours': expiresInHours,
      },
    );
    return FamilyInvitation.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 撤销邀请码
  static Future<void> revokeInvitation(
    String familyId,
    String invitationId,
  ) async {
    await _client.request(
      '/api/v1/families/$familyId/invitations/$invitationId',
      method: 'DELETE',
      auth: true,
    );
  }

  /// 获取家庭设置项列表
  static Future<List<FamilySetting>> fetchSettings(String familyId) async {
    final res = await _client.getList(
      '/api/v1/families/$familyId/settings',
      auth: true,
    );
    return res
        .map((e) => FamilySetting.fromJson((e as Map).cast<String, dynamic>()))
        .toList();
  }

  /// 新增或更新家庭设置项
  static Future<FamilySetting> upsertSetting(
    String familyId,
    String key,
    dynamic value,
  ) async {
    final res = await _client.request(
      '/api/v1/families/$familyId/settings/${Uri.encodeComponent(key)}',
      method: 'PUT',
      auth: true,
      body: {'value': value},
    );
    return FamilySetting.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 删除家庭设置项
  static Future<void> deleteSetting(String familyId, String key) async {
    await _client.request(
      '/api/v1/families/$familyId/settings/${Uri.encodeComponent(key)}',
      method: 'DELETE',
      auth: true,
    );
  }
}
