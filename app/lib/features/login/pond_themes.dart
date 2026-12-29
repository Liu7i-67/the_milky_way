import 'dart:typed_data';
import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';

/// 点击湖面涟漪池上限（与 water.frag u_ripples[24] 一一对应）
const int kMaxRipples = 24;

/// 小黄鸭游动尾流涟漪池上限（与 water.frag u_duckWakes[16] 一一对应）
const int kMaxDuckWakes = 16;

/// 单条小黄鸭尾流涟漪的存活时长（秒）
const double kDuckWakeLifetime = 3.6;

/// 小黄鸭尾流涟漪的最小生成间距（逻辑像素）
const double kDuckWakeStepPx = 14.0;

/// 点击波纹的最大存活时长（秒）
const double kRippleLifetime = 5.8;

/// 线性插值工具
double lerpDoubleVal(double a, double b, double t) => a + (b - a) * t;

/// 原地线性插值 Float64List(3)（避免每帧分配新数组）
void lerpVec3Into(Float64List out, List<double> target, double t) {
  out[0] += (target[0] - out[0]) * t;
  out[1] += (target[1] - out[1]) * t;
  out[2] += (target[2] - out[2]) * t;
}

/// 昼夜三档水体与光影主题目标参数（1:1 对齐 frontend/src/constants/waterThemes.ts）
class WaterThemeConfig {
  final List<double> deepColor;
  final List<double> shallowColor;
  final List<double> skyColor;
  final List<double> horizonColor;
  final List<double> sunColor;
  final List<double> sparkleColor;
  final List<double> sunDir;
  final double causticsStrength;
  final double starStrength;
  final double glitterSharpness;
  final double underwaterVisibility;
  final List<double> underwaterTint;

  const WaterThemeConfig({
    required this.deepColor,
    required this.shallowColor,
    required this.skyColor,
    required this.horizonColor,
    required this.sunColor,
    required this.sparkleColor,
    required this.sunDir,
    required this.causticsStrength,
    required this.starStrength,
    required this.glitterSharpness,
    required this.underwaterVisibility,
    required this.underwaterTint,
  });

  static const WaterThemeConfig day = WaterThemeConfig(
    deepColor: [0.018, 0.24, 0.42],
    shallowColor: [0.055, 0.54, 0.7],
    skyColor: [0.36, 0.76, 0.96],
    horizonColor: [0.78, 0.94, 0.99],
    sunColor: [1.0, 0.98, 0.9],
    sparkleColor: [1.0, 0.99, 0.95],
    sunDir: [0.18, 0.52, 0.83],
    causticsStrength: 0.34,
    starStrength: 0.0,
    glitterSharpness: 145.0,
    underwaterVisibility: 0.94,
    underwaterTint: [0.84, 0.98, 0.96],
  );

  static const WaterThemeConfig dusk = WaterThemeConfig(
    deepColor: [0.11, 0.09, 0.24],
    shallowColor: [0.38, 0.19, 0.34],
    skyColor: [0.72, 0.33, 0.42],
    horizonColor: [0.99, 0.65, 0.37],
    sunColor: [1.0, 0.72, 0.34],
    sparkleColor: [1.0, 0.88, 0.6],
    sunDir: [-0.22, 0.25, 0.94],
    causticsStrength: 0.1,
    starStrength: 0.16,
    glitterSharpness: 92.0,
    underwaterVisibility: 0.75,
    underwaterTint: [0.85, 0.68, 0.74],
  );

  static const WaterThemeConfig night = WaterThemeConfig(
    deepColor: [0.014, 0.042, 0.105],
    shallowColor: [0.032, 0.115, 0.23],
    skyColor: [0.036, 0.085, 0.2],
    horizonColor: [0.12, 0.21, 0.36],
    sunColor: [0.76, 0.89, 1.0],
    sparkleColor: [0.88, 0.96, 1.0],
    sunDir: [0.24, 0.42, 0.87],
    causticsStrength: 0.03,
    starStrength: 0.92,
    glitterSharpness: 188.0,
    underwaterVisibility: 0.62,
    underwaterTint: [0.42, 0.58, 0.78],
  );

  static WaterThemeConfig of(TimeMode mode) {
    switch (mode) {
      case TimeMode.day:
        return day;
      case TimeMode.dusk:
        return dusk;
      case TimeMode.night:
        return night;
    }
  }
}

/// 可变运行时着色器主题参数，用于昼夜切换时平滑插值过渡
class MutableWaterUniforms {
  final Float64List deepColor;
  final Float64List shallowColor;
  final Float64List skyColor;
  final Float64List horizonColor;
  final Float64List sunColor;
  final Float64List sparkleColor;
  final Float64List sunDir;
  double causticsStrength;
  double starStrength;
  double glitterSharpness;
  double underwaterVisibility;
  final Float64List underwaterTint;

  MutableWaterUniforms.from(WaterThemeConfig cfg)
      : deepColor = Float64List.fromList(cfg.deepColor),
        shallowColor = Float64List.fromList(cfg.shallowColor),
        skyColor = Float64List.fromList(cfg.skyColor),
        horizonColor = Float64List.fromList(cfg.horizonColor),
        sunColor = Float64List.fromList(cfg.sunColor),
        sparkleColor = Float64List.fromList(cfg.sparkleColor),
        sunDir = Float64List.fromList(cfg.sunDir),
        causticsStrength = cfg.causticsStrength,
        starStrength = cfg.starStrength,
        glitterSharpness = cfg.glitterSharpness,
        underwaterVisibility = cfg.underwaterVisibility,
        underwaterTint = Float64List.fromList(cfg.underwaterTint);

  /// 按指数衰减因子平滑过渡到目标昼夜主题
  void blendToward(WaterThemeConfig target, double blend) {
    lerpVec3Into(deepColor, target.deepColor, blend);
    lerpVec3Into(shallowColor, target.shallowColor, blend);
    lerpVec3Into(skyColor, target.skyColor, blend);
    lerpVec3Into(horizonColor, target.horizonColor, blend);
    lerpVec3Into(sunColor, target.sunColor, blend);
    lerpVec3Into(sparkleColor, target.sparkleColor, blend);
    lerpVec3Into(sunDir, target.sunDir, blend);
    causticsStrength = lerpDoubleVal(causticsStrength, target.causticsStrength, blend);
    starStrength = lerpDoubleVal(starStrength, target.starStrength, blend);
    glitterSharpness = lerpDoubleVal(glitterSharpness, target.glitterSharpness, blend);
    underwaterVisibility =
        lerpDoubleVal(underwaterVisibility, target.underwaterVisibility, blend);
    lerpVec3Into(underwaterTint, target.underwaterTint, blend);
  }
}

/// 小黄鸭昼夜三档光照配色（1:1 对齐 frontend/src/constants/duckLighting.ts）
class DuckLightingPalette {
  final Color crownHighlight;
  final Color bodyMid;
  final Color bodyShadow;
  final Color rimLight;
  final Color waterBounce;
  final Color aoColor;
  final Color billTop;
  final Color billMid;
  final Color billDark;
  final Color eyeReflect;
  final Color meniscusColor;
  final Color dropShadowColor;
  final double dropShadowBlur;

  const DuckLightingPalette({
    required this.crownHighlight,
    required this.bodyMid,
    required this.bodyShadow,
    required this.rimLight,
    required this.waterBounce,
    required this.aoColor,
    required this.billTop,
    required this.billMid,
    required this.billDark,
    required this.eyeReflect,
    required this.meniscusColor,
    required this.dropShadowColor,
    required this.dropShadowBlur,
  });

  static DuckLightingPalette of(TimeMode mode) {
    switch (mode) {
      case TimeMode.day:
        return const DuckLightingPalette(
          crownHighlight: Color(0xFFFFFDF0),
          bodyMid: Color(0xFFFBD34D),
          bodyShadow: Color(0xFFCA8A04),
          rimLight: Color(0xFFFFFBEB),
          waterBounce: Color(0xFF7DD3FC),
          aoColor: Color(0xFF713F12),
          billTop: Color(0xFFFDBA74),
          billMid: Color(0xFFEA580C),
          billDark: Color(0xFF9A3412),
          eyeReflect: Color(0xFFE0F2FE),
          meniscusColor: Color(0xC7E0F2FE),
          dropShadowColor: Color(0x47075985),
          dropShadowBlur: 10.0,
        );
      case TimeMode.dusk:
        return const DuckLightingPalette(
          crownHighlight: Color(0xFFFEF3C7),
          bodyMid: Color(0xFFF59E0B),
          bodyShadow: Color(0xFF7C2D12),
          rimLight: Color(0xFFFDBA74),
          waterBounce: Color(0xFFC084FC),
          aoColor: Color(0xFF4A1D4A),
          billTop: Color(0xFFFDBA74),
          billMid: Color(0xFFDC2626),
          billDark: Color(0xFF7C2D12),
          eyeReflect: Color(0xFFFDE68A),
          meniscusColor: Color(0xADFDBA74),
          dropShadowColor: Color(0x73311438),
          dropShadowBlur: 12.0,
        );
      case TimeMode.night:
        return const DuckLightingPalette(
          crownHighlight: Color(0xFFCBD5E1),
          bodyMid: Color(0xFFA18A3A),
          bodyShadow: Color(0xFF1E293B),
          rimLight: Color(0xFFBAE6FD),
          waterBounce: Color(0xFF38BDF8),
          aoColor: Color(0xFF0F172A),
          billTop: Color(0xFF94A3B8),
          billMid: Color(0xFF9A4A2E),
          billDark: Color(0xFF331D1A),
          eyeReflect: Color(0xFFBAE6FD),
          meniscusColor: Color(0x99BAE6FD),
          dropShadowColor: Color(0xB3020617),
          dropShadowBlur: 14.0,
        );
    }
  }
}

/// 单条点击波纹数据（u/v 使用左下角原点归一化坐标）
class RipplePoint {
  final double u;
  final double v;
  final double startTime;
  final double strength;

  const RipplePoint({
    required this.u,
    required this.v,
    required this.startTime,
    required this.strength,
  });
}

/// 小黄鸭尾流小涟漪数据（u/v 使用左下角原点归一化坐标）
class DuckWakePoint {
  final double u;
  final double v;
  final double startTime;
  final double strength;

  const DuckWakePoint({
    required this.u,
    required this.v,
    required this.startTime,
    required this.strength,
  });
}

/// 小黄鸭自主游动物理状态（1:1 对齐 DuckPhysics）
class DuckPhysicsState {
  double x;
  double y;
  double vx;
  double vy;
  double angle;
  double bankAngle;
  bool facingRight;
  double lastWakeTime;
  double curiosity;

  DuckPhysicsState({
    required this.x,
    required this.y,
    this.vx = 0.72,
    this.vy = 0.3,
    this.angle = 0.35,
    this.bankAngle = 0.0,
    this.facingRight = true,
    this.lastWakeTime = 0.0,
    this.curiosity = 0.0,
  });
}
