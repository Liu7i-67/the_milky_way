/// 单条日记条目
class DiaryEntryDTO {
  final String id;
  final String date; // YYYY-MM-DD
  final String title;
  final String content;
  final String createdAt;
  final String updatedAt;

  const DiaryEntryDTO({
    required this.id,
    required this.date,
    required this.title,
    required this.content,
    required this.createdAt,
    required this.updatedAt,
  });

  factory DiaryEntryDTO.fromJson(Map<String, dynamic> json) => DiaryEntryDTO(
        id: json['id']?.toString() ?? '',
        date: json['date']?.toString() ?? '',
        title: json['title']?.toString() ?? '',
        content: json['content']?.toString() ?? '',
        createdAt: json['createdAt']?.toString() ?? '',
        updatedAt: json['updatedAt']?.toString() ?? '',
      );
}

/// 按月查询日记响应
class DiaryMonthListResponse {
  final String month;
  final List<DiaryEntryDTO> items;

  const DiaryMonthListResponse({
    required this.month,
    required this.items,
  });

  factory DiaryMonthListResponse.fromJson(Map<String, dynamic> json) =>
      DiaryMonthListResponse(
        month: json['month']?.toString() ?? '',
        items: (json['items'] as List<dynamic>? ?? const [])
            .map((e) => DiaryEntryDTO.fromJson((e as Map).cast<String, dynamic>()))
            .toList(),
      );
}
