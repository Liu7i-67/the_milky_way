import 'package:dio/dio.dart';
import '../core/config/app_config.dart';
import '../models/github_release_model.dart';

/// GitHub Release 检查更新 API 服务（使用独立 Dio 实例，避免携带业务鉴权头或触发 401 刷新）
class AppUpdateApi {
  final Dio _dio;

  AppUpdateApi({Dio? dio}) : _dio = dio ?? _buildDio();

  /// 构建独立 Dio 实例：保留系统默认 TLS 校验，不挂载业务拦截器
  static Dio _buildDio() {
    return Dio(
      BaseOptions(
        connectTimeout: AppConfig.updateCheckTimeout,
        receiveTimeout: AppConfig.updateCheckTimeout,
        followRedirects: true,
        headers: const {
          'Accept': 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'the-milky-way-app',
        },
      ),
    );
  }

  /// 暴露底层 Dio 实例给 `ApkInstaller` 复用
  Dio get dio => _dio;

  /// 获取 GitHub 仓库最新正式 Release
  ///
  /// - 仓库尚无正式 Release（HTTP 404）或异常返回草稿/预发布时返回 `null`。
  /// - 网络异常、超时、API 限流等抛出带中文文案的 [AppUpdateException]。
  Future<GithubReleaseInfo?> fetchLatestRelease() async {
    try {
      final response = await _dio.get<dynamic>(
        AppConfig.githubLatestReleaseUrl,
        options: Options(
          responseType: ResponseType.json,
          receiveTimeout: AppConfig.updateCheckTimeout,
          validateStatus: (status) => status != null && status < 600,
        ),
      );

      final status = response.statusCode ?? 0;
      if (status == 404) {
        // 仓库当前尚未发布任何正式 Release
        return null;
      }

      if (status == 403 || status == 429) {
        final remaining = response.headers.value('x-ratelimit-remaining');
        final dataStr = response.data?.toString().toLowerCase() ?? '';
        if (remaining == '0' || dataStr.contains('rate limit')) {
          throw AppUpdateException(
            type: AppUpdateErrorType.rateLimited,
            message: 'GitHub API 请求频率受限，请稍后再试',
            statusCode: status,
          );
        }
      }

      if (status != 200) {
        throw AppUpdateException(
          type: AppUpdateErrorType.server,
          message: '检查更新失败（HTTP $status）',
          statusCode: status,
        );
      }

      final body = response.data;
      if (body is! Map) {
        throw const AppUpdateException(
          type: AppUpdateErrorType.invalidResponse,
          message: '更新信息格式异常',
        );
      }

      final info = GithubReleaseInfo.fromJson(Map<String, dynamic>.from(body));
      if (info.tagName.isEmpty) {
        throw const AppUpdateException(
          type: AppUpdateErrorType.invalidResponse,
          message: '更新信息缺少版本标签',
        );
      }
      if (info.draft || info.prerelease) {
        return null;
      }
      return info;
    } on AppUpdateException {
      rethrow;
    } on DioException catch (err) {
      if (err.type == DioExceptionType.connectionTimeout ||
          err.type == DioExceptionType.sendTimeout ||
          err.type == DioExceptionType.receiveTimeout) {
        throw const AppUpdateException(
          type: AppUpdateErrorType.timeout,
          message: '检查更新超时，请确认网络可访问 GitHub 后重试',
        );
      }
      throw const AppUpdateException(
        type: AppUpdateErrorType.network,
        message: '无法连接 GitHub，请检查网络后重试',
      );
    }
  }
}
