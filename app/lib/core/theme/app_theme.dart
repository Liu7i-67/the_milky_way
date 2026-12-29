import 'package:flutter/material.dart';

/// 湖面昼夜光影模式：日间 / 黄昏 / 夜间
enum TimeMode { day, dusk, night }

/// 主题偏好：auto 表示按设备本地时间自动切换
enum ThemePreference { auto, day, dusk, night }

/// 根据当前小时解析自动昼夜模式（与管理端保持一致）
TimeMode resolveAutoTimeMode([DateTime? now]) {
  final hour = (now ?? DateTime.now()).hour;
  if (hour >= 6 && hour < 17) {
    return TimeMode.day;
  }
  if (hour >= 17 && hour < 20) {
    return TimeMode.dusk;
  }
  return TimeMode.night;
}

/// 将主题偏好解析为实际生效的昼夜模式
TimeMode resolveTimeMode(ThemePreference pref) {
  switch (pref) {
    case ThemePreference.auto:
      return resolveAutoTimeMode();
    case ThemePreference.day:
      return TimeMode.day;
    case ThemePreference.dusk:
      return TimeMode.dusk;
    case ThemePreference.night:
      return TimeMode.night;
  }
}

/// 湖畔毛玻璃配色令牌
class LakePalette {
  final TimeMode mode;
  final bool isDay;
  final LinearGradient backgroundGradient;
  final Color glassFill;
  final Color glassBorder;
  final Color textPrimary;
  final Color textSecondary;
  final Color divider;
  final Color accent;
  final Color accentSoft;
  final Color inputFill;
  final Color chipBg;
  final Color danger;
  final Color success;
  final Color warning;
  final Brightness brightness;

  const LakePalette({
    required this.mode,
    required this.isDay,
    required this.backgroundGradient,
    required this.glassFill,
    required this.glassBorder,
    required this.textPrimary,
    required this.textSecondary,
    required this.divider,
    required this.accent,
    required this.accentSoft,
    required this.inputFill,
    required this.chipBg,
    required this.danger,
    required this.success,
    required this.warning,
    required this.brightness,
  });

  static LakePalette of(TimeMode mode) {
    switch (mode) {
      case TimeMode.day:
        return const LakePalette(
          mode: TimeMode.day,
          isDay: true,
          backgroundGradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              Color(0xFFC8ECFA),
              Color(0xFF7ECAE8),
              Color(0xFF2E95BA),
              Color(0xFF145E84),
            ],
          ),
          glassFill: Color(0xBDFFFFFF),
          glassBorder: Color(0xD9FFFFFF),
          textPrimary: Color(0xFF0F172A),
          textSecondary: Color(0xFF475569),
          divider: Color(0x1A0F172A),
          accent: Color(0xFF0284C7),
          accentSoft: Color(0x1F0284C7),
          inputFill: Color(0xCCFFFFFF),
          chipBg: Color(0xB3F1F5F9),
          danger: Color(0xFFE11D48),
          success: Color(0xFF059669),
          warning: Color(0xFFD97706),
          brightness: Brightness.light,
        );
      case TimeMode.dusk:
        return const LakePalette(
          mode: TimeMode.dusk,
          isDay: false,
          backgroundGradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              Color(0xFF3E2650),
              Color(0xFF8B3E5E),
              Color(0xFFCF7654),
              Color(0xFF2A1F42),
            ],
          ),
          glassFill: Color(0x8A1E1530),
          glassBorder: Color(0x38FFFFFF),
          textPrimary: Color(0xFFFDF4F0),
          textSecondary: Color(0xC7F5DCD2),
          divider: Color(0x26FFFFFF),
          accent: Color(0xFFF59E0B),
          accentSoft: Color(0x33F59E0B),
          inputFill: Color(0x33FFFFFF),
          chipBg: Color(0x26FFFFFF),
          danger: Color(0xFFFB7185),
          success: Color(0xFF34D399),
          warning: Color(0xFFFBBF24),
          brightness: Brightness.dark,
        );
      case TimeMode.night:
        return const LakePalette(
          mode: TimeMode.night,
          isDay: false,
          backgroundGradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              Color(0xFF0A142B),
              Color(0xFF0F2445),
              Color(0xFF0B1C38),
              Color(0xFF060E20),
            ],
          ),
          glassFill: Color(0x8F0F1C36),
          glassBorder: Color(0x2EFFFFFF),
          textPrimary: Color(0xFFF1F5F9),
          textSecondary: Color(0xA6CBD5E1),
          divider: Color(0x1FFFFFFF),
          accent: Color(0xFF38BDF8),
          accentSoft: Color(0x2E38BDF8),
          inputFill: Color(0x1FFFFFFF),
          chipBg: Color(0x1FFFFFFF),
          danger: Color(0xFFFB7185),
          success: Color(0xFF34D399),
          warning: Color(0xFFFBBF24),
          brightness: Brightness.dark,
        );
    }
  }
}

/// 根据昼夜模式构造 Material 3 ThemeData
ThemeData buildLakeTheme(TimeMode mode) {
  final p = LakePalette.of(mode);
  final scheme = ColorScheme.fromSeed(
    seedColor: p.accent,
    brightness: p.brightness,
    primary: p.accent,
    error: p.danger,
  );
  return ThemeData(
    useMaterial3: true,
    brightness: p.brightness,
    colorScheme: scheme,
    scaffoldBackgroundColor: Colors.transparent,
    dividerColor: p.divider,
    appBarTheme: AppBarTheme(
      backgroundColor: Colors.transparent,
      foregroundColor: p.textPrimary,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(
        color: p.textPrimary,
        fontSize: 18,
        fontWeight: FontWeight.w700,
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: p.inputFill,
      isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: p.glassBorder),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: p.glassBorder),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: p.accent, width: 1.5),
      ),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: p.isDay ? const Color(0xFFF8FCFF) : const Color(0xFF13203A),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: p.isDay ? const Color(0xFFF4F9FC) : const Color(0xFF101C33),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
  );
}
