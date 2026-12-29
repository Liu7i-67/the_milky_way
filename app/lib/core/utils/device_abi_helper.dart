import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

/// 读取当前 Android 设备支持的 CPU ABI 列表（非 Android 或异常时优雅降级返回空列表）
class DeviceAbiHelper {
  const DeviceAbiHelper._();

  static const MethodChannel _channel =
      MethodChannel('cn.llylq.the_milky_way/device_info');

  /// 返回按优先级排序的 ABI 列表（例如 `['arm64-v8a', 'armeabi-v7a']`）
  static Future<List<String>> getSupportedAbis() async {
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) {
      return const [];
    }
    try {
      final result =
          await _channel.invokeMethod<List<dynamic>>('getSupportedAbis');
      if (result == null) return const [];
      return result
          .map((e) => e.toString().trim())
          .where((e) => e.isNotEmpty)
          .toList();
    } on MissingPluginException {
      return const [];
    } on PlatformException {
      return const [];
    } catch (_) {
      return const [];
    }
  }
}
