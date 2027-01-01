/// 开发计划完成状态筛选值
enum DevPlanStatusFilter {
  pending('pending', '未完成'),
  completed('completed', '已完成'),
  all('all', '全部');

  final String value;
  final String label;
  const DevPlanStatusFilter(this.value, this.label);
}

/// 单条开发计划记录 DTO
class DevPlanEntryDTO {
  /// 字典项主键 ID
  final String id;

  /// 计划标题（可空，未填写时为空字符串）
  final String title;

  /// 开发计划正文内容（必填）
  final String content;

  /// 是否已完成
  final bool isCompleted;

  /// 创建时间（ISO 8601 UTC 字符串）
  final String createdAt;

  /// 最后更新时间（ISO 8601 UTC 字符串）
  final String updatedAt;

  const DevPlanEntryDTO({
    required this.id,
    required this.title,
    required this.content,
    required this.isCompleted,
    required this.createdAt,
    required this.updatedAt,
  });

  factory DevPlanEntryDTO.fromJson(Map<String, dynamic> json) {
    return DevPlanEntryDTO(
      id: json['id']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      content: json['content']?.toString() ?? '',
      isCompleted: json['isCompleted'] == true,
      createdAt: json['createdAt']?.toString() ?? '',
      updatedAt: json['updatedAt']?.toString() ?? '',
    );
  }
}

/// 开发计划分页列表响应体
class DevPlanListResponse {
  final List<DevPlanEntryDTO> items;
  final int total;
  final int page;
  final int pageSize;
  final int totalPages;

  const DevPlanListResponse({
    required this.items,
    required this.total,
    required this.page,
    required this.pageSize,
    required this.totalPages,
  });

  factory DevPlanListResponse.fromJson(Map<String, dynamic> json) {
    final rawItems = (json['items'] as List?) ?? const [];
    return DevPlanListResponse(
      items: rawItems
          .map((e) => DevPlanEntryDTO.fromJson((e as Map).cast<String, dynamic>()))
          .toList(),
      total: (json['total'] as num?)?.toInt() ?? 0,
      page: (json['page'] as num?)?.toInt() ?? 1,
      pageSize: (json['pageSize'] as num?)?.toInt() ?? 20,
      totalPages: (json['totalPages'] as num?)?.toInt() ?? 0,
    );
  }
}
