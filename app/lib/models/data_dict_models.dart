/// 数据字典关联人员简要信息
class DataDictUserBrief {
  final String id;
  final String displayName;

  const DataDictUserBrief({required this.id, required this.displayName});

  factory DataDictUserBrief.fromJson(Map<String, dynamic> json) =>
      DataDictUserBrief(
        id: json['id']?.toString() ?? '',
        displayName: json['displayName']?.toString() ?? '',
      );
}

/// 数据字典家庭下拉选项
class DataDictFamilyOption {
  final String id;
  final String name;
  final bool isActive;

  const DataDictFamilyOption({
    required this.id,
    required this.name,
    required this.isActive,
  });

  factory DataDictFamilyOption.fromJson(Map<String, dynamic> json) =>
      DataDictFamilyOption(
        id: json['id']?.toString() ?? '',
        name: json['name']?.toString() ?? '',
        isActive: json['isActive'] != false,
      );
}

/// 数据字典分类 DTO
class DataDictCategoryDTO {
  final String id;
  final String? familyId;
  final String name;
  final int itemCount;
  final int enabledItemCount;
  final String createdAt;
  final String updatedAt;

  const DataDictCategoryDTO({
    required this.id,
    this.familyId,
    required this.name,
    required this.itemCount,
    required this.enabledItemCount,
    required this.createdAt,
    required this.updatedAt,
  });

  factory DataDictCategoryDTO.fromJson(Map<String, dynamic> json) =>
      DataDictCategoryDTO(
        id: json['id']?.toString() ?? '',
        familyId: json['familyId']?.toString(),
        name: json['name']?.toString() ?? '',
        itemCount: (json['itemCount'] as num?)?.toInt() ?? 0,
        enabledItemCount: (json['enabledItemCount'] as num?)?.toInt() ?? 0,
        createdAt: json['createdAt']?.toString() ?? '',
        updatedAt: json['updatedAt']?.toString() ?? '',
      );
}

/// 数据字典项 DTO
class DataDictItemDTO {
  final String id;
  final String? familyId;
  final String categoryId;
  final String categoryName;
  final String title;
  final String value;
  final String remark;
  final int sortOrder;
  final bool isEnabled;
  final String? createdBy;
  final DataDictUserBrief? creator;
  final String? updatedBy;
  final DataDictUserBrief? updater;
  final String createdAt;
  final String updatedAt;

  const DataDictItemDTO({
    required this.id,
    this.familyId,
    required this.categoryId,
    required this.categoryName,
    required this.title,
    required this.value,
    required this.remark,
    required this.sortOrder,
    required this.isEnabled,
    this.createdBy,
    this.creator,
    this.updatedBy,
    this.updater,
    required this.createdAt,
    required this.updatedAt,
  });

  String get scopeLabel => familyId != null ? '家庭私有' : '系统全局';

  factory DataDictItemDTO.fromJson(Map<String, dynamic> json) => DataDictItemDTO(
        id: json['id']?.toString() ?? '',
        familyId: json['familyId']?.toString(),
        categoryId: json['categoryId']?.toString() ?? '',
        categoryName: json['categoryName']?.toString() ?? '',
        title: json['title']?.toString() ?? '',
        value: json['value']?.toString() ?? '',
        remark: json['remark']?.toString() ?? '',
        sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
        isEnabled: json['isEnabled'] != false,
        createdBy: json['createdBy']?.toString(),
        creator: json['creator'] is Map
            ? DataDictUserBrief.fromJson(
                (json['creator'] as Map).cast<String, dynamic>())
            : null,
        updatedBy: json['updatedBy']?.toString(),
        updater: json['updater'] is Map
            ? DataDictUserBrief.fromJson(
                (json['updater'] as Map).cast<String, dynamic>())
            : null,
        createdAt: json['createdAt']?.toString() ?? '',
        updatedAt: json['updatedAt']?.toString() ?? '',
      );
}

/// 数据字典项列表响应
class DataDictItemListResponse {
  final List<DataDictItemDTO> items;
  final int total;
  final int? page;
  final int? pageSize;
  final int? totalPages;
  final bool truncated;

  const DataDictItemListResponse({
    required this.items,
    required this.total,
    this.page,
    this.pageSize,
    this.totalPages,
    required this.truncated,
  });

  factory DataDictItemListResponse.fromJson(Map<String, dynamic> json) =>
      DataDictItemListResponse(
        items: (json['items'] as List<dynamic>? ?? const [])
            .map((e) =>
                DataDictItemDTO.fromJson((e as Map).cast<String, dynamic>()))
            .toList(),
        total: (json['total'] as num?)?.toInt() ?? 0,
        page: (json['page'] as num?)?.toInt(),
        pageSize: (json['pageSize'] as num?)?.toInt(),
        totalPages: (json['totalPages'] as num?)?.toInt(),
        truncated: json['truncated'] == true,
      );
}
