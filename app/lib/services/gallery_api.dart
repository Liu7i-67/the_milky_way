import 'dart:convert';
import 'dart:io';
import 'package:dio/dio.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';
import '../core/network/api_client.dart';
import '../core/network/api_error.dart';
import '../models/gallery_models.dart';

/// 待上传图片项（封装本地路径与逐张备注/分类元数据）
class GalleryUploadItem {
  final String filePath;
  final String fileName;
  final String category;
  final String remark;

  const GalleryUploadItem({
    required this.filePath,
    required this.fileName,
    this.category = '图片',
    this.remark = '',
  });
}

/// 图库模块 API 封装（对应后端 /api/v1/gallery）
class GalleryApi {
  const GalleryApi._();

  static final ApiClient _client = ApiClient.instance;

  /// 获取图库运行配置状态（七牛云是否可用、OCR 是否开启、默认分类、单文件上限）
  static Future<GalleryConfigStatusDTO> getConfig() async {
    final res = await _client.getMap('/api/v1/gallery/config');
    return GalleryConfigStatusDTO.fromJson(res);
  }

  /// 获取当前用户所有图片分类及数量统计
  static Future<List<GalleryCategoryDTO>> listCategories() async {
    final res = await _client.getList('/api/v1/gallery/categories');
    return res
        .map((e) => GalleryCategoryDTO.fromJson((e as Map).cast<String, dynamic>()))
        .toList();
  }

  /// 分页查询当前用户的图库图片列表
  static Future<GalleryListResponse> listImages({
    String? category,
    GalleryStorageType? storageType,
    GalleryOcrStatus? ocrStatus,
    String? keyword,
    int page = 1,
    int pageSize = 24,
  }) async {
    final query = <String, String>{
      'page': page.toString(),
      'pageSize': pageSize.toString(),
      if (category != null && category.trim().isNotEmpty)
        'category': category.trim(),
      if (storageType != null) 'storageType': storageType.value,
      if (ocrStatus != null) 'ocrStatus': ocrStatus.value,
      if (keyword != null && keyword.trim().isNotEmpty)
        'keyword': keyword.trim(),
    };
    final res = await _client.getMap('/api/v1/gallery', query: query);
    return GalleryListResponse.fromJson(res);
  }

  /// 按 ID 获取单张图片详情
  static Future<GalleryImageDTO> getById(String id) async {
    final res = await _client.getMap('/api/v1/gallery/${Uri.encodeComponent(id)}');
    return GalleryImageDTO.fromJson(res);
  }

  /// 批量上传图片（multipart/form-data）
  static Future<List<GalleryImageDTO>> uploadImages({
    required List<GalleryUploadItem> items,
    required GalleryStorageType storageType,
    required String defaultCategory,
  }) async {
    final normalizedCategory =
        defaultCategory.trim().isEmpty ? '图片' : defaultCategory.trim();
    final fields = <String, String>{
      'storageType': storageType.value,
      'category': normalizedCategory,
      'categories': jsonEncode(items.map((e) => e.category.trim().isEmpty ? normalizedCategory : e.category.trim()).toList()),
      'remarks': jsonEncode(items.map((e) => e.remark).toList()),
    };

    final res = await _client.uploadMultipart(
      '/api/v1/gallery/upload',
      fields: fields,
      buildFiles: () async {
        final files = <http.MultipartFile>[];
        for (final item in items) {
          files.add(
            await http.MultipartFile.fromPath(
              'files',
              item.filePath,
              filename: item.fileName,
            ),
          );
        }
        return files;
      },
    );

    if (res is List) {
      return res
          .map((e) => GalleryImageDTO.fromJson((e as Map).cast<String, dynamic>()))
          .toList();
    }
    return const [];
  }

  /// 更新单张图片备注或分类
  static Future<GalleryImageDTO> updateImage(
    String id, {
    String? category,
    String? remark,
  }) async {
    final body = <String, dynamic>{
      if (category != null) 'category': category.trim(),
      'remark': ?remark,
    };
    final res = await _client.request(
      '/api/v1/gallery/${Uri.encodeComponent(id)}',
      method: 'PATCH',
      body: body,
    );
    return GalleryImageDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 手动重新触发单张图片 OCR 识别
  static Future<GalleryImageDTO> retryOcr(String id) async {
    final res = await _client.request(
      '/api/v1/gallery/${Uri.encodeComponent(id)}/ocr',
      method: 'POST',
    );
    return GalleryImageDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 删除单张图片
  static Future<void> deleteImage(String id) async {
    await _client.request(
      '/api/v1/gallery/${Uri.encodeComponent(id)}',
      method: 'DELETE',
    );
  }

  /// 批量删除图片，返回实际删除数量
  static Future<int> batchDeleteImages(List<String> ids) async {
    final res = await _client.request(
      '/api/v1/gallery/batch-delete',
      method: 'POST',
      body: {'ids': ids},
    );
    if (res is Map) {
      return (res['deletedCount'] as num?)?.toInt() ?? 0;
    }
    return 0;
  }

  /// 下载原图到本地缓存目录并返回文件路径（带下载进度回调）
  static Future<File> downloadOriginalImage(
    GalleryImageDTO item, {
    void Function(int received, int total)? onProgress,
  }) async {
    final tokens = await _client.readTokens();
    final tempDir = await getTemporaryDirectory();
    final galleryDir = Directory('${tempDir.path}/gallery_downloads');
    if (!await galleryDir.exists()) {
      await galleryDir.create(recursive: true);
    }

    // 保留安全的文件名，避免非法路径字符
    final rawName = item.originalName.trim().isNotEmpty
        ? item.originalName.trim()
        : 'image-${item.id}.jpg';
    final safeName = rawName.replaceAll(RegExp(r'[\\/:*?"<>|]'), '_');
    final savePath = '${galleryDir.path}/${item.id.substring(0, 8)}_$safeName';

    final dio = Dio(
      BaseOptions(
        connectTimeout: const Duration(seconds: 20),
        receiveTimeout: const Duration(seconds: 60),
        headers: {
          if (tokens != null && tokens.accessToken.isNotEmpty)
            'Authorization': 'Bearer ${tokens.accessToken}',
        },
      ),
    );

    final url = '${_client.baseUrl}/api/v1/gallery/${Uri.encodeComponent(item.id)}/download';
    try {
      await dio.download(
        url,
        savePath,
        onReceiveProgress: onProgress,
      );
      return File(savePath);
    } on DioException catch (err) {
      throw ApiError(
        statusCode: err.response?.statusCode ?? 0,
        errorCode: 'DOWNLOAD_ERROR',
        message: '下载图片失败，请稍后重试',
        path: '/api/v1/gallery/${item.id}/download',
      );
    }
  }
}
