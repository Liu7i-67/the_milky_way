import '../core/network/api_client.dart';
import '../models/data_dict_models.dart';

/// 通用数据字典模块 API 封装（对应后端 /api/v1/data-dict）
class DataDictApi {
  const DataDictApi._();

  static final ApiClient _client = ApiClient.instance;

  /// 查询全库家庭下拉选项
  static Future<List<DataDictFamilyOption>> fetchFamilies({
    String? keyword,
  }) async {
    final query = <String, String>{};
    if (keyword != null && keyword.trim().isNotEmpty) {
      query['keyword'] = keyword.trim();
    }
    final res = await _client.getMap(
      '/api/v1/data-dict/families',
      query: query,
      auth: true,
    );
    return (res['items'] as List<dynamic>? ?? const [])
        .map((e) =>
            DataDictFamilyOption.fromJson((e as Map).cast<String, dynamic>()))
        .toList();
  }

  /// 查询数据字典分类列表
  static Future<List<DataDictCategoryDTO>> fetchCategories({
    String? familyId,
    String? scope,
    String? keyword,
    bool? onlyEnabled,
  }) async {
    final query = <String, String>{};
    if (familyId != null && familyId.trim().isNotEmpty) {
      query['familyId'] = familyId.trim();
    }
    if (scope != null && scope.isNotEmpty) query['scope'] = scope;
    if (keyword != null && keyword.trim().isNotEmpty) {
      query['keyword'] = keyword.trim();
    }
    if (onlyEnabled != null) {
      query['onlyEnabled'] = onlyEnabled ? 'true' : 'false';
    }
    final res = await _client.getMap(
      '/api/v1/data-dict/categories',
      query: query,
      auth: true,
    );
    return (res['items'] as List<dynamic>? ?? const [])
        .map((e) =>
            DataDictCategoryDTO.fromJson((e as Map).cast<String, dynamic>()))
        .toList();
  }

  /// 多条件分页查询数据字典项列表
  static Future<DataDictItemListResponse> fetchItems({
    bool paginated = true,
    int page = 1,
    int pageSize = 20,
    String scope = 'all',
    String? familyId,
    String? categoryId,
    bool? isEnabled,
    String? title,
    String? value,
    String? remark,
  }) async {
    final query = <String, String>{
      'paginated': paginated ? 'true' : 'false',
      'page': page.toString(),
      'pageSize': pageSize.toString(),
      'scope': scope,
    };
    if (scope != 'global' && familyId != null && familyId.trim().isNotEmpty) {
      query['familyId'] = familyId.trim();
    }
    if (categoryId != null && categoryId.trim().isNotEmpty) {
      query['categoryId'] = categoryId.trim();
    }
    if (isEnabled != null) {
      query['isEnabled'] = isEnabled ? 'true' : 'false';
    }
    if (title != null && title.trim().isNotEmpty) {
      query['title'] = title.trim();
    }
    if (value != null && value.trim().isNotEmpty) {
      query['value'] = value.trim();
    }
    if (remark != null && remark.trim().isNotEmpty) {
      query['remark'] = remark.trim();
    }
    final res = await _client.getMap(
      '/api/v1/data-dict/items',
      query: query,
      auth: true,
    );
    return DataDictItemListResponse.fromJson(res);
  }

  /// 新增数据字典项
  static Future<DataDictItemDTO> createItem({
    String? familyId,
    required String categoryName,
    required String title,
    String value = '',
    String remark = '',
    int sortOrder = 0,
    bool isEnabled = true,
  }) async {
    final res = await _client.request(
      '/api/v1/data-dict/items',
      method: 'POST',
      auth: true,
      body: {
        'familyId': (familyId == null || familyId.isEmpty) ? null : familyId,
        'categoryName': categoryName.trim(),
        'title': title.trim(),
        'value': value,
        'remark': remark,
        'sortOrder': sortOrder,
        'isEnabled': isEnabled,
      },
    );
    return DataDictItemDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 编辑数据字典项
  static Future<DataDictItemDTO> updateItem(
    String id, {
    required String categoryName,
    required String title,
    required String value,
    required String remark,
    required int sortOrder,
    required bool isEnabled,
  }) async {
    final res = await _client.request(
      '/api/v1/data-dict/items/${Uri.encodeComponent(id)}',
      method: 'PATCH',
      auth: true,
      body: {
        'categoryName': categoryName.trim(),
        'title': title.trim(),
        'value': value,
        'remark': remark,
        'sortOrder': sortOrder,
        'isEnabled': isEnabled,
      },
    );
    return DataDictItemDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 切换字典项启用/停用状态
  static Future<DataDictItemDTO> updateStatus(
    String id,
    bool isEnabled,
  ) async {
    final res = await _client.request(
      '/api/v1/data-dict/items/${Uri.encodeComponent(id)}/status',
      method: 'PATCH',
      auth: true,
      body: {'isEnabled': isEnabled},
    );
    return DataDictItemDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 删除数据字典项
  static Future<void> deleteItem(String id) async {
    await _client.request(
      '/api/v1/data-dict/items/${Uri.encodeComponent(id)}',
      method: 'DELETE',
      auth: true,
    );
  }
}
