import '../core/network/api_client.dart';
import '../models/password_book_models.dart';

/// 个人密码本模块 API 封装（对应后端 /api/v1/password-book，无需传入家庭 ID）
class PasswordBookApi {
  const PasswordBookApi._();

  static final ApiClient _client = ApiClient.instance;

  /// 分页查询当前登录用户的密码本记录
  static Future<PasswordBookListResponse> fetchList({
    String? keyword,
    int page = 1,
    int pageSize = 20,
  }) async {
    final trimmed = keyword?.trim() ?? '';
    final res = await _client.getMap(
      '/api/v1/password-book',
      query: {
        if (trimmed.isNotEmpty) 'keyword': trimmed,
        'page': page.toString(),
        'pageSize': pageSize.toString(),
      },
      auth: true,
    );
    return PasswordBookListResponse.fromJson(res);
  }

  /// 新增一条密码本记录
  static Future<PasswordBookEntryDTO> create({
    required String name,
    required String account,
    required String password,
    String loginUrl = '',
    String remark = '',
  }) async {
    final res = await _client.request(
      '/api/v1/password-book',
      method: 'POST',
      auth: true,
      body: {
        'name': name.trim(),
        'account': account.trim(),
        'password': password,
        'loginUrl': loginUrl.trim(),
        'remark': remark.trim(),
      },
    );
    return PasswordBookEntryDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 更新指定密码本记录
  static Future<PasswordBookEntryDTO> update(
    String id, {
    String? name,
    String? account,
    String? password,
    String? loginUrl,
    String? remark,
  }) async {
    final res = await _client.request(
      '/api/v1/password-book/${Uri.encodeComponent(id)}',
      method: 'PATCH',
      auth: true,
      body: {
        if (name != null) 'name': name.trim(),
        if (account != null) 'account': account.trim(),
        'password': ?password,
        if (loginUrl != null) 'loginUrl': loginUrl.trim(),
        if (remark != null) 'remark': remark.trim(),
      },
    );
    return PasswordBookEntryDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 复制密码本内容后将该记录排到列表第一位（仅刷新更新时间，不改变业务内容）
  static Future<PasswordBookEntryDTO> promote(String id) async {
    final res = await _client.request(
      '/api/v1/password-book/${Uri.encodeComponent(id)}/promote',
      method: 'POST',
      auth: true,
    );
    return PasswordBookEntryDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 删除指定密码本记录
  static Future<void> delete(String id) async {
    await _client.request(
      '/api/v1/password-book/${Uri.encodeComponent(id)}',
      method: 'DELETE',
      auth: true,
    );
  }
}
