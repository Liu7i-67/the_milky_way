import 'dart:io';
import 'package:dio/dio.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import '../config/app_config.dart';
import 'version_utils.dart';

/// APK 下载与调起系统安装工具
class ApkInstaller {
  final Dio dio;

  ApkInstaller(this.dio);

  /// 返回应用私有临时目录下供本次更新使用的 APK 路径
  Future<String> tempApkPath(String version) async {
    final dir = await getTemporaryDirectory();
    final safeVersion = sanitizeFileNameSegment(version);
    return '${dir.path}/the-milky-way-update-$safeVersion.apk';
  }

  /// 下载 APK 到 [savePath]，下载前若同名文件存在会先清理。
  ///
  /// [onProgress] 参数依次为：`progress`（0~100，未知总长时为 -1）、`received`、`total`。
  /// 取消或异常时自动清理半成品文件。
  Future<void> download({
    required String url,
    required String savePath,
    required void Function(int progress, int received, int total) onProgress,
    required CancelToken cancelToken,
  }) async {
    final file = File(savePath);
    if (await file.exists()) {
      await file.delete();
    }
    if (!await file.parent.exists()) {
      await file.parent.create(recursive: true);
    }

    try {
      await dio.download(
        url,
        savePath,
        cancelToken: cancelToken,
        options: Options(
          followRedirects: true,
          receiveTimeout: AppConfig.apkDownloadReceiveTimeout,
          headers: const {'User-Agent': 'the-milky-way-app'},
        ),
        onReceiveProgress: (received, total) {
          if (total <= 0) {
            onProgress(-1, received, total);
          } else {
            final percent = ((received / total) * 100).floor().clamp(0, 100);
            onProgress(percent, received, total);
          }
        },
      );
    } catch (_) {
      // 取消或下载失败时尽力清理半成品文件
      if (await file.exists()) {
        try {
          await file.delete();
        } catch (_) {}
      }
      rethrow;
    }
  }

  /// 调起 Android 系统安装界面并返回结果（调用方应校验 `result.type`）
  Future<OpenResult> install(String savePath) {
    return OpenFilex.open(
      savePath,
      type: 'application/vnd.android.package-archive',
    );
  }
}
