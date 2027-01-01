import '../core/network/api_client.dart';
import '../models/dev_plan_models.dart';

/// 开发计划模块 API 封装（对应后端 /api/v1/dev-plan，底层复用数据字典表）
class DevPlanApi {
  const DevPlanApi._();

  static final ApiClient _client = ApiClient.instance;

  /// 分页查询当前登录用户的开发计划列表
  static Future<DevPlanListResponse> fetchList({
    DevPlanStatusFilter status = DevPlanStatusFilter.pending,
    String? keyword,
    int page = 1,
    int pageSize = 20,
  }) async {
    final trimmed = keyword?.trim() ?? '';
    final res = await _client.getMap(
      '/api/v1/dev-plan',
      query: {
        'status': status.value,
        if (trimmed.isNotEmpty) 'keyword': trimmed,
        'page': page.toString(),
        'pageSize': pageSize.toString(),
      },
      auth: true,
    );
    return DevPlanListResponse.fromJson(res);
  }

  /// 新增一条开发计划
  static Future<DevPlanEntryDTO> create({
    String title = '',
    required String content,
    bool isCompleted = false,
  }) async {
    final res = await _client.request(
      '/api/v1/dev-plan',
      method: 'POST',
      auth: true,
      body: {
        'title': title.trim(),
        'content': content.trim(),
        'isCompleted': isCompleted,
      },
    );
    return DevPlanEntryDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 更新指定开发计划
  static Future<DevPlanEntryDTO> update(
    String id, {
    String? title,
    String? content,
    bool? isCompleted,
  }) async {
    final res = await _client.request(
      '/api/v1/dev-plan/${Uri.encodeComponent(id)}',
      method: 'PATCH',
      auth: true,
      body: {
        if (title != null) 'title': title.trim(),
        if (content != null) 'content': content.trim(),
        'isCompleted': ?isCompleted,
      },
    );
    return DevPlanEntryDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 快速切换指定开发计划的完成状态
  static Future<DevPlanEntryDTO> toggleStatus(
    String id,
    bool isCompleted,
  ) async {
    final res = await _client.request(
      '/api/v1/dev-plan/${Uri.encodeComponent(id)}/status',
      method: 'PATCH',
      auth: true,
      body: {'isCompleted': isCompleted},
    );
    return DevPlanEntryDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 删除指定开发计划
  static Future<void> delete(String id) async {
    await _client.request(
      '/api/v1/dev-plan/${Uri.encodeComponent(id)}',
      method: 'DELETE',
      auth: true,
    );
  }
}
