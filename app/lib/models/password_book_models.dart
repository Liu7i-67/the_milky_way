/// 单条密码本记录
class PasswordBookEntryDTO {
  final String id;
  final String name;
  final String account;
  final String password;
  final String loginUrl;
  final String remark;
  final String createdAt;
  final String updatedAt;

  const PasswordBookEntryDTO({
    required this.id,
    required this.name,
    required this.account,
    required this.password,
    required this.loginUrl,
    required this.remark,
    required this.createdAt,
    required this.updatedAt,
  });

  factory PasswordBookEntryDTO.fromJson(Map<String, dynamic> json) =>
      PasswordBookEntryDTO(
        id: json['id']?.toString() ?? '',
        name: json['name']?.toString() ?? '',
        account: json['account']?.toString() ?? '',
        password: json['password']?.toString() ?? '',
        loginUrl: json['loginUrl']?.toString() ?? '',
        remark: json['remark']?.toString() ?? '',
        createdAt: json['createdAt']?.toString() ?? '',
        updatedAt: json['updatedAt']?.toString() ?? '',
      );
}

/// 密码本列表响应
class PasswordBookListResponse {
  final List<PasswordBookEntryDTO> items;
  final int total;
  final int page;
  final int pageSize;
  final int totalPages;

  const PasswordBookListResponse({
    required this.items,
    required this.total,
    required this.page,
    required this.pageSize,
    required this.totalPages,
  });

  factory PasswordBookListResponse.fromJson(Map<String, dynamic> json) =>
      PasswordBookListResponse(
        items: (json['items'] as List<dynamic>? ?? const [])
            .map((e) =>
                PasswordBookEntryDTO.fromJson((e as Map).cast<String, dynamic>()))
            .toList(),
        total: (json['total'] as num?)?.toInt() ?? 0,
        page: (json['page'] as num?)?.toInt() ?? 1,
        pageSize: (json['pageSize'] as num?)?.toInt() ?? 20,
        totalPages: (json['totalPages'] as num?)?.toInt() ?? 0,
      );
}
