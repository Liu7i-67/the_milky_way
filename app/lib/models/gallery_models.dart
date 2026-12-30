import '../core/network/api_client.dart';

/// 图库图片存储位置
enum GalleryStorageType {
  /// 本地服务器存储
  server('server', '服务器'),

  /// 七牛云对象存储
  qiniu('qiniu', '七牛云');

  const GalleryStorageType(this.value, this.label);

  final String value;
  final String label;

  static GalleryStorageType fromValue(String? raw) {
    return raw == 'qiniu' ? GalleryStorageType.qiniu : GalleryStorageType.server;
  }
}

/// 图库图片 OCR 识别状态
enum GalleryOcrStatus {
  pending('pending', '待识别'),
  processing('processing', '识别中'),
  completed('completed', '已识别'),
  failed('failed', '识别失败'),
  skipped('skipped', '已跳过');

  const GalleryOcrStatus(this.value, this.label);

  final String value;
  final String label;

  static GalleryOcrStatus fromValue(String? raw) {
    for (final item in GalleryOcrStatus.values) {
      if (item.value == raw) return item;
    }
    return GalleryOcrStatus.skipped;
  }
}

/// 图库图片 DTO（对应后端 /api/v1/gallery）
class GalleryImageDTO {
  final String id;
  final String userId;
  final String? familyId;
  final String originalName;
  final String mimeType;
  final String thumbMimeType;
  final GalleryStorageType storageType;
  final String category;
  final String remark;
  final String originalKey;
  final String originalUrl;
  final int originalSize;
  final int width;
  final int height;
  final String thumbKey;
  final String thumbUrl;
  final int thumbSize;
  final int thumbWidth;
  final int thumbHeight;
  final GalleryOcrStatus ocrStatus;
  final String ocrText;
  final String? ocrError;
  final String? ocrProcessedAt;
  final String createdAt;
  final String updatedAt;

  const GalleryImageDTO({
    required this.id,
    required this.userId,
    this.familyId,
    required this.originalName,
    required this.mimeType,
    required this.thumbMimeType,
    required this.storageType,
    required this.category,
    required this.remark,
    required this.originalKey,
    required this.originalUrl,
    required this.originalSize,
    required this.width,
    required this.height,
    required this.thumbKey,
    required this.thumbUrl,
    required this.thumbSize,
    required this.thumbWidth,
    required this.thumbHeight,
    required this.ocrStatus,
    required this.ocrText,
    this.ocrError,
    this.ocrProcessedAt,
    required this.createdAt,
    required this.updatedAt,
  });

  factory GalleryImageDTO.fromJson(Map<String, dynamic> json) {
    return GalleryImageDTO(
      id: (json['id'] as String?) ?? '',
      userId: (json['userId'] as String?) ?? '',
      familyId: json['familyId'] as String?,
      originalName: (json['originalName'] as String?) ?? '',
      mimeType: (json['mimeType'] as String?) ?? 'image/jpeg',
      thumbMimeType: (json['thumbMimeType'] as String?) ?? 'image/webp',
      storageType: GalleryStorageType.fromValue(json['storageType'] as String?),
      category: (json['category'] as String?) ?? '图片',
      remark: (json['remark'] as String?) ?? '',
      originalKey: (json['originalKey'] as String?) ?? '',
      originalUrl: (json['originalUrl'] as String?) ?? '',
      originalSize: (json['originalSize'] as num?)?.toInt() ?? 0,
      width: (json['width'] as num?)?.toInt() ?? 0,
      height: (json['height'] as num?)?.toInt() ?? 0,
      thumbKey: (json['thumbKey'] as String?) ?? '',
      thumbUrl: (json['thumbUrl'] as String?) ?? '',
      thumbSize: (json['thumbSize'] as num?)?.toInt() ?? 0,
      thumbWidth: (json['thumbWidth'] as num?)?.toInt() ?? 0,
      thumbHeight: (json['thumbHeight'] as num?)?.toInt() ?? 0,
      ocrStatus: GalleryOcrStatus.fromValue(json['ocrStatus'] as String?),
      ocrText: (json['ocrText'] as String?) ?? '',
      ocrError: json['ocrError'] as String?,
      ocrProcessedAt: json['ocrProcessedAt'] as String?,
      createdAt: (json['createdAt'] as String?) ?? '',
      updatedAt: (json['updatedAt'] as String?) ?? '',
    );
  }

  /// 计算缩略图宽高比（高 / 宽），用于最短列瀑布流高度估算
  double get aspectRatioHeightOverWidth {
    if (thumbWidth > 0 && thumbHeight > 0) {
      return (thumbHeight / thumbWidth).clamp(0.45, 2.2);
    }
    if (width > 0 && height > 0) {
      return (height / width).clamp(0.45, 2.2);
    }
    return 1.0;
  }

  /// 解析缩略图可访问完整地址
  String get resolvedThumbUrl => resolveGalleryAssetUrl(thumbUrl);

  /// 解析原图可访问完整地址
  String get resolvedOriginalUrl => resolveGalleryAssetUrl(originalUrl);
}

/// 图片分类统计 DTO
class GalleryCategoryDTO {
  final String name;
  final int count;

  const GalleryCategoryDTO({
    required this.name,
    required this.count,
  });

  factory GalleryCategoryDTO.fromJson(Map<String, dynamic> json) {
    return GalleryCategoryDTO(
      name: (json['name'] as String?) ?? '',
      count: (json['count'] as num?)?.toInt() ?? 0,
    );
  }
}

/// 图库分页列表响应
class GalleryListResponse {
  final List<GalleryImageDTO> items;
  final int total;
  final int page;
  final int pageSize;
  final bool hasMore;

  const GalleryListResponse({
    required this.items,
    required this.total,
    required this.page,
    required this.pageSize,
    required this.hasMore,
  });

  factory GalleryListResponse.fromJson(Map<String, dynamic> json) {
    final rawItems = (json['items'] as List<dynamic>?) ?? const [];
    return GalleryListResponse(
      items: rawItems
          .map((e) => GalleryImageDTO.fromJson((e as Map).cast<String, dynamic>()))
          .toList(),
      total: (json['total'] as num?)?.toInt() ?? 0,
      page: (json['page'] as num?)?.toInt() ?? 1,
      pageSize: (json['pageSize'] as num?)?.toInt() ?? 24,
      hasMore: (json['hasMore'] as bool?) ?? false,
    );
  }
}

/// 图库运行配置状态 DTO
class GalleryConfigStatusDTO {
  final bool qiniuEnabled;
  final bool ocrEnabled;
  final String defaultCategory;
  final int maxFileSizeMb;

  const GalleryConfigStatusDTO({
    required this.qiniuEnabled,
    required this.ocrEnabled,
    required this.defaultCategory,
    required this.maxFileSizeMb,
  });

  factory GalleryConfigStatusDTO.fromJson(Map<String, dynamic> json) {
    return GalleryConfigStatusDTO(
      qiniuEnabled: (json['qiniuEnabled'] as bool?) ?? false,
      ocrEnabled: (json['ocrEnabled'] as bool?) ?? false,
      defaultCategory: (json['defaultCategory'] as String?) ?? '图片',
      maxFileSizeMb: (json['maxFileSizeMb'] as num?)?.toInt() ?? 20,
    );
  }
}

/// 解析图片资源完整地址（相对路径自动补全后端 baseUrl，七牛等外链原样返回）
String resolveGalleryAssetUrl(String url) {
  final trimmed = url.trim();
  if (trimmed.isEmpty) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  final base = ApiClient.instance.baseUrl;
  return '$base${trimmed.startsWith('/') ? '' : '/'}$trimmed';
}

/// 格式化文件体积显示
String formatGalleryBytes(int bytes) {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return '$bytes B';
  if (bytes < 1024 * 1024) {
    return '${(bytes / 1024).toStringAsFixed(1)} KB';
  }
  return '${(bytes / (1024 * 1024)).toStringAsFixed(2)} MB';
}
