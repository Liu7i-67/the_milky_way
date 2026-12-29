import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../config/app_config.dart';
import 'app_theme.dart';

/// 主题偏好状态管理（支持 auto / day / dusk / night 并本地持久化）
class ThemeStore extends ChangeNotifier {
  ThemePreference _preference = ThemePreference.auto;
  TimeMode _timeMode = resolveAutoTimeMode();

  ThemePreference get preference => _preference;
  TimeMode get timeMode => _timeMode;
  LakePalette get palette => LakePalette.of(_timeMode);
  bool get isDay => _timeMode == TimeMode.day;

  /// 从本地缓存恢复主题偏好
  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(AppConfig.themePreferenceStorageKey);
    if (saved != null) {
      for (final item in ThemePreference.values) {
        if (item.name == saved) {
          _preference = item;
          break;
        }
      }
    }
    _timeMode = resolveTimeMode(_preference);
    notifyListeners();
  }

  /// 切换主题偏好并写入本地缓存
  Future<void> setPreference(ThemePreference next) async {
    if (_preference == next) return;
    _preference = next;
    _timeMode = resolveTimeMode(next);
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(AppConfig.themePreferenceStorageKey, next.name);
  }
}
