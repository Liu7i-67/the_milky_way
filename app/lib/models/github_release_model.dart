import '../core/config/app_config.dart';

/// GitHub Release 附件（Asset）数据模型
class GithubReleaseAsset {
  /// 附件文件名
  final String name;

  /// 浏览器直接下载地址
  final String browserDownloadUrl;

  /// 文件大小（字节）
  final int size;

  /// MIME 内容类型
  final String contentType;

  const GithubReleaseAsset({
    required this.name,
    required this.browserDownloadUrl,
    this.size = 0,
    this.contentType = '',
  });

  /// 防御性解析 JSON，字段缺失或类型异常时按默认值兜底
  factory GithubReleaseAsset.fromJson(Map<String, dynamic> json) {
    return GithubReleaseAsset(
      name: json['name'] is String ? (json['name'] as String).trim() : '',
      browserDownloadUrl: json['browser_download_url'] is String
          ? (json['browser_download_url'] as String).trim()
          : '',
      size: json['size'] is num ? (json['size'] as num).toInt() : 0,
      contentType: json['content_type'] is String
          ? (json['content_type'] as String).trim()
          : '',
    );
  }
}

/// GitHub Release 信息数据模型（对应 `GET /repos/{owner}/{repo}/releases/latest`）
class GithubReleaseInfo {
  /// 发布标签名（如 `v1.0.1` 或 `1.0.1`）
  final String tagName;

  /// Release 展示标题（为空时回退至 `tagName`）
  final String name;

  /// 更新说明 Markdown 原文
  final String body;

  /// Release 详情网页地址
  final String htmlUrl;

  /// 是否为草稿
  final bool draft;

  /// 是否为预发布版本
  final bool prerelease;

  /// 发布时间（UTC，可为空）
  final DateTime? publishedAt;

  /// 附件列表
  final List<GithubReleaseAsset> assets;

  const GithubReleaseInfo({
    required this.tagName,
    required this.name,
    required this.body,
    required this.htmlUrl,
    this.draft = false,
    this.prerelease = false,
    this.publishedAt,
    this.assets = const [],
  });

  /// 防御性解析 GitHub Release JSON，过滤异常附件元素
  factory GithubReleaseInfo.fromJson(Map<String, dynamic> json) {
    final rawTag =
        json['tag_name'] is String ? (json['tag_name'] as String).trim() : '';
    final rawName =
        json['name'] is String ? (json['name'] as String).trim() : '';
    final rawBody = json['body'] is String ? json['body'] as String : '';
    final rawHtmlUrl = json['html_url'] is String
        ? (json['html_url'] as String).trim()
        : '';
    final rawPublished =
        json['published_at'] is String ? json['published_at'] as String : null;
    final rawAssets = json['assets'];

    final parsedAssets = <GithubReleaseAsset>[];
    if (rawAssets is List) {
      for (final item in rawAssets) {
        if (item is Map) {
          parsedAssets.add(
            GithubReleaseAsset.fromJson(Map<String, dynamic>.from(item)),
          );
        }
      }
    }

    return GithubReleaseInfo(
      tagName: rawTag,
      name: rawName.isNotEmpty ? rawName : rawTag,
      body: rawBody,
      htmlUrl: rawHtmlUrl.isNotEmpty
          ? rawHtmlUrl
          : AppConfig.githubReleasesPageUrl,
      draft: json['draft'] is bool ? json['draft'] as bool : false,
      prerelease:
          json['prerelease'] is bool ? json['prerelease'] as bool : false,
      publishedAt:
          rawPublished != null ? DateTime.tryParse(rawPublished) : null,
      assets: parsedAssets,
    );
  }
}

/// 检查更新异常类型
enum AppUpdateErrorType {
  network,
  timeout,
  rateLimited,
  invalidResponse,
  server,
}

/// 检查更新领域异常，携带面向用户的简体中文提示文案
class AppUpdateException implements Exception {
  final AppUpdateErrorType type;
  final String message;
  final int? statusCode;

  const AppUpdateException({
    required this.type,
    required this.message,
    this.statusCode,
  });

  @override
  String toString() => message;
}
