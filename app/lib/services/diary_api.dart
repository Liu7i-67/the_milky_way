import '../core/network/api_client.dart';
import '../models/diary_models.dart';

/// 个人日记模块 API 封装（对应后端 /api/v1/diaries）
class DiaryApi {
  const DiaryApi._();

  static final ApiClient _client = ApiClient.instance;

  /// 按月查询当前登录用户的日记列表（month 格式：YYYY-MM）
  static Future<DiaryMonthListResponse> fetchByMonth(String month) async {
    final res = await _client.getMap(
      '/api/v1/diaries',
      query: {'month': month},
      auth: true,
    );
    return DiaryMonthListResponse.fromJson(res);
  }

  /// 新增一条日记
  static Future<DiaryEntryDTO> create({
    required String date,
    String title = '',
    required String content,
  }) async {
    final res = await _client.request(
      '/api/v1/diaries',
      method: 'POST',
      auth: true,
      body: {
        'date': date,
        'title': title.trim(),
        'content': content,
      },
    );
    return DiaryEntryDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 更新指定日记
  static Future<DiaryEntryDTO> update(
    String id, {
    String? title,
    String? content,
  }) async {
    final res = await _client.request(
      '/api/v1/diaries/${Uri.encodeComponent(id)}',
      method: 'PATCH',
      auth: true,
      body: {
        if (title != null) 'title': title.trim(),
        'content': ?content,
      },
    );
    return DiaryEntryDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 删除指定日记
  static Future<void> delete(String id) async {
    await _client.request(
      '/api/v1/diaries/${Uri.encodeComponent(id)}',
      method: 'DELETE',
      auth: true,
    );
  }
}
