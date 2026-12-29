import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';
import 'pond_themes.dart';

/// 写实小黄鸭矢量渲染器（1:1 复刻 frontend/src/components/duck/RealisticDuckSVG.tsx）
/// 包含多层绒毛质感、昼夜三档光影、边缘柔光、自然眨眼、吃水线遮罩与水面倒影
class RealisticDuckPainter extends CustomPainter {
  final TimeMode timeMode;
  final bool inWater;
  final bool isReflection;
  final double elapsedSec;

  const RealisticDuckPainter({
    required this.timeMode,
    this.inWater = true,
    this.isReflection = false,
    this.elapsedSec = 0.0,
  });

  /// SVG viewBox="0 0 140 124" 到当前画布的等比缩放绘制
  static void drawDuck(
    Canvas canvas,
    Size size, {
    required TimeMode timeMode,
    required bool inWater,
    required bool isReflection,
    required double elapsedSec,
    bool withDropShadow = true,
  }) {
    final light = DuckLightingPalette.of(timeMode);
    final scale = math.min(size.width / 140.0, size.height / 124.0);
    final offsetX = (size.width - 140.0 * scale) * 0.5;
    final offsetY = (size.height - 124.0 * scale) * 0.5;

    canvas.save();
    canvas.translate(offsetX, offsetY);
    canvas.scale(scale, scale);

    // 1. 整体昼夜投影（仅主体绘制）
    if (withDropShadow && !isReflection) {
      final shadowPaint = Paint()
        ..color = light.dropShadowColor
        ..maskFilter = MaskFilter.blur(BlurStyle.normal, light.dropShadowBlur);
      canvas.drawOval(
        Rect.fromCenter(center: const Offset(65, 92), width: 76, height: 22),
        shadowPaint,
      );
    }

    // 2. 水面吃水线接触阴影与双层弯月形水膜高光
    if (inWater && !isReflection) {
      canvas.drawOval(
        Rect.fromCenter(center: const Offset(65, 97), width: 88, height: 15),
        Paint()
          ..color = light.aoColor.withValues(
            alpha: timeMode == TimeMode.night ? 0.56 : 0.34,
          ),
      );

      final m1 = Path()
        ..moveTo(20, 96.5)
        ..quadraticBezierTo(45, 101.5, 68, 100.5)
        ..quadraticBezierTo(92, 99.5, 109, 94.5);
      canvas.drawPath(
        m1,
        Paint()
          ..color = light.meniscusColor.withValues(alpha: light.meniscusColor.a * 0.88)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.6
          ..strokeCap = StrokeCap.round,
      );

      final m2 = Path()
        ..moveTo(28, 99.5)
        ..quadraticBezierTo(62, 103.5, 98, 98.5);
      canvas.drawPath(
        m2,
        Paint()
          ..color = light.meniscusColor.withValues(alpha: light.meniscusColor.a * 0.58)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 0.9
          ..strokeCap = StrokeCap.round,
      );
    }

    // 3. 小黄鸭主体（水中启用底部渐隐吃水线遮罩）
    if (inWater && !isReflection) {
      canvas.saveLayer(const Rect.fromLTWH(0, 0, 140, 124), Paint());
      _drawDuckGeometry(canvas, light, timeMode, isReflection, elapsedSec);

      // dstIn 渐隐遮罩：0..82% 完全不透明，93% 45%，100% 透明
      canvas.drawRect(
        const Rect.fromLTWH(0, 0, 140, 124),
        Paint()
          ..blendMode = BlendMode.dstIn
          ..shader = const LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [
              Colors.white,
              Colors.white,
              Color.fromRGBO(255, 255, 255, 0.45),
              Color.fromRGBO(255, 255, 255, 0.0),
            ],
            stops: [0.0, 0.82, 0.93, 1.0],
          ).createShader(const Rect.fromLTWH(0, 0, 140, 124)),
      );
      canvas.restore();
    } else {
      _drawDuckGeometry(canvas, light, timeMode, isReflection, elapsedSec);
    }

    canvas.restore();
  }

  /// 计算自然眨眼纵向缩放（1:1 复刻 CSS @keyframes duckNaturalBlink 4.6s）
  static double _blinkScaleY(double elapsedSec) {
    final p = (elapsedSec % 4.6) / 4.6;
    if (p < 0.91 || p > 0.98) return 1.0;
    if (p <= 0.945) {
      final t = (p - 0.91) / 0.035;
      final eased = t * t * (3 - 2 * t);
      return 1.0 - eased * 0.92;
    } else {
      final t = (p - 0.945) / 0.035;
      final eased = t * t * (3 - 2 * t);
      return 0.08 + eased * 0.92;
    }
  }

  /// 绘制完整 SVG 几何与多层光影渐变
  static void _drawDuckGeometry(
    Canvas canvas,
    DuckLightingPalette light,
    TimeMode timeMode,
    bool isReflection,
    double elapsedSec,
  ) {
    // body 渐变
    final bodyRect = const Rect.fromLTWH(16, 49, 89, 52);
    final bodyShader = RadialGradient(
      center: const Alignment(-0.08, -0.44),
      focal: const Alignment(-0.16, -0.56),
      radius: 0.72,
      colors: [
        light.crownHighlight,
        light.bodyMid,
        light.bodyShadow,
        light.aoColor.withValues(alpha: 0.92),
      ],
      stops: const [0.0, 0.42, 0.82, 1.0],
    ).createShader(bodyRect);

    // 翘尾
    final tailPath = Path()
      ..moveTo(26, 70)
      ..cubicTo(18, 64, 15, 56, 20, 53)
      ..cubicTo(25, 51, 31, 56, 37, 61)
      ..close();
    canvas.drawPath(tailPath, Paint()..shader = bodyShader);

    // 尾羽边缘光
    final tailRim = Path()
      ..moveTo(23, 65)
      ..cubicTo(18, 61, 17, 57, 20, 55);
    canvas.drawPath(
      tailRim,
      Paint()
        ..color = light.rimLight.withValues(alpha: 0.72)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.2
        ..strokeCap = StrokeCap.round,
    );

    // 身体主体
    final bodyPath = Path()
      ..moveTo(24, 72)
      ..cubicTo(24, 58, 38, 54, 54, 55)
      ..cubicTo(68, 56, 76, 49, 82, 54)
      ..cubicTo(96, 59, 106, 72, 104, 84)
      ..cubicTo(102, 95, 86, 101, 64, 101)
      ..cubicTo(41, 101, 24, 92, 24, 72)
      ..close();
    canvas.drawPath(bodyPath, Paint()..shader = bodyShader);

    // 胸前高光弧面
    final chestRect = const Rect.fromLTWH(64, 56, 37, 40);
    final chestPath = Path()
      ..moveTo(72, 56)
      ..cubicTo(86, 58, 100, 68, 100, 81)
      ..cubicTo(99, 90, 88, 96, 74, 96)
      ..cubicTo(64, 96, 62, 74, 72, 56)
      ..close();
    canvas.drawPath(
      chestPath,
      Paint()
        ..shader = RadialGradient(
          center: const Alignment(0.24, -0.36),
          radius: 0.75,
          colors: [
            light.crownHighlight.withValues(alpha: 0.78),
            light.bodyMid.withValues(alpha: 0.78),
            light.bodyShadow.withValues(alpha: 0.78),
          ],
          stops: const [0.0, 0.55, 1.0],
        ).createShader(chestRect),
    );

    // 腹部水面反光（waterBounce）
    final bouncePath = Path()
      ..moveTo(27, 83)
      ..cubicTo(36, 96, 86, 99, 101, 85)
      ..cubicTo(98, 95, 84, 101, 64, 101)
      ..cubicTo(42, 101, 29, 94, 27, 83)
      ..close();
    canvas.drawPath(
      bouncePath,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.bottomCenter,
          end: Alignment.topCenter,
          colors: [
            light.waterBounce.withValues(alpha: 0.52),
            light.waterBounce.withValues(alpha: 0.14),
            light.waterBounce.withValues(alpha: 0.0),
          ],
          stops: const [0.0, 0.45, 1.0],
        ).createShader(const Rect.fromLTWH(27, 83, 74, 18)),
    );

    // 颈下环境光遮蔽阴影
    final neckAo = Path()
      ..moveTo(71, 53)
      ..cubicTo(77, 56, 86, 56, 92, 52)
      ..cubicTo(88, 58, 78, 60, 70, 57)
      ..close();
    canvas.drawPath(neckAo, Paint()..color = light.aoColor.withValues(alpha: 0.28));

    // 翅膀阴影
    canvas.save();
    canvas.translate(1.0, 2.5);
    final wingShadow = Path()
      ..moveTo(36, 69)
      ..cubicTo(45, 62, 68, 62, 77, 73)
      ..cubicTo(80, 79, 73, 88, 56, 89)
      ..cubicTo(42, 89, 32, 80, 36, 69)
      ..close();
    canvas.drawPath(wingShadow, Paint()..color = light.aoColor.withValues(alpha: 0.22));
    canvas.restore();

    // 翅膀主体
    final wingRect = const Rect.fromLTWH(32, 61, 47, 26);
    final wingPath = Path()
      ..moveTo(35, 67)
      ..cubicTo(45, 60, 68, 60, 76, 71)
      ..cubicTo(79, 77, 72, 86, 55, 87)
      ..cubicTo(41, 87, 31, 78, 35, 67)
      ..close();
    canvas.drawPath(
      wingPath,
      Paint()
        ..shader = LinearGradient(
          begin: const Alignment(-0.6, -0.8),
          end: const Alignment(0.7, 0.9),
          colors: [
            light.crownHighlight.withValues(alpha: 0.95),
            light.bodyMid,
            light.bodyShadow,
          ],
          stops: const [0.0, 0.45, 1.0],
        ).createShader(wingRect),
    );

    // 翅羽纹理高光与暗线
    final wf1 = Path()
      ..moveTo(41, 72)
      ..cubicTo(51, 68, 63, 69, 71, 75);
    canvas.drawPath(
      wf1,
      Paint()
        ..color = light.crownHighlight.withValues(alpha: 0.55)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.4
        ..strokeCap = StrokeCap.round,
    );

    final wf2 = Path()
      ..moveTo(44, 78)
      ..cubicTo(53, 75, 62, 76, 68, 80);
    canvas.drawPath(
      wf2,
      Paint()
        ..color = light.bodyShadow.withValues(alpha: 0.35)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.1
        ..strokeCap = StrokeCap.round,
    );

    final wf3 = Path()
      ..moveTo(39, 75)
      ..cubicTo(46, 73, 54, 73, 60, 76);
    canvas.drawPath(
      wf3,
      Paint()
        ..color = light.crownHighlight.withValues(alpha: 0.4)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 0.9
        ..strokeCap = StrokeCap.round,
    );

    // 头部
    final headRect = const Rect.fromLTWH(64, 21, 41, 39);
    final headPath = Path()
      ..moveTo(66, 56)
      ..cubicTo(64, 43, 68, 25, 83, 22)
      ..cubicTo(96, 20, 105, 29, 105, 41)
      ..cubicTo(105, 51, 97, 58, 86, 59)
      ..cubicTo(77, 60, 68, 60, 66, 56)
      ..close();
    canvas.drawPath(
      headPath,
      Paint()
        ..shader = RadialGradient(
          center: const Alignment(-0.12, -0.48),
          radius: 0.72,
          colors: [
            light.crownHighlight,
            light.bodyMid,
            light.bodyShadow,
            light.aoColor.withValues(alpha: 0.88),
          ],
          stops: const [0.0, 0.48, 0.88, 1.0],
        ).createShader(headRect),
    );

    // 头顶柔光轮廓（softGlow）
    final headRim = Path()
      ..moveTo(72, 28)
      ..cubicTo(78, 22, 91, 21, 99, 28);
    final rimAlpha = timeMode == TimeMode.night ? 0.68 : 0.84;
    canvas.drawPath(
      headRim,
      Paint()
        ..color = light.rimLight.withValues(alpha: rimAlpha * 0.55)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3.2
        ..strokeCap = StrokeCap.round
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 1.2),
    );
    canvas.drawPath(
      headRim,
      Paint()
        ..color = light.rimLight.withValues(alpha: rimAlpha)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.0
        ..strokeCap = StrokeCap.round,
    );

    // 背部轮廓边缘光
    final backRim = Path()
      ..moveTo(29, 61)
      ..cubicTo(38, 55, 53, 54, 65, 56);
    canvas.drawPath(
      backRim,
      Paint()
        ..color = light.rimLight.withValues(
          alpha: timeMode == TimeMode.night ? 0.45 : 0.68,
        )
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.6
        ..strokeCap = StrokeCap.round,
    );

    // 绒毛细丝（头顶 / 颊边 / 胸毛）
    final tuftPaint = Paint()
      ..color = light.crownHighlight.withValues(alpha: 0.58)
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(const Offset(77, 24), const Offset(75, 21.5), tuftPaint..strokeWidth = 1.1);
    canvas.drawLine(const Offset(82, 22.5), const Offset(81, 19.8), tuftPaint..strokeWidth = 1.1);
    canvas.drawLine(const Offset(87, 22.8), const Offset(87.5, 20.2), tuftPaint..strokeWidth = 1.0);
    canvas.drawLine(const Offset(92, 24.5), const Offset(93.5, 22.5), tuftPaint..strokeWidth = 0.9);
    canvas.drawPath(
      Path()
        ..moveTo(71, 42)
        ..cubicTo(73, 44, 76, 45, 79, 44.5),
      Paint()
        ..color = light.crownHighlight.withValues(alpha: 0.58 * 0.45)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.0
        ..strokeCap = StrokeCap.round,
    );
    canvas.drawPath(
      Path()
        ..moveTo(94, 67)
        ..cubicTo(96, 70, 97, 74, 96, 77),
      Paint()
        ..color = light.crownHighlight.withValues(alpha: 0.58 * 0.5)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.1
        ..strokeCap = StrokeCap.round,
    );

    // 鸭喙主体
    final billRect = const Rect.fromLTWH(99, 37.5, 26, 12.7);
    final billPath = Path()
      ..moveTo(101, 38)
      ..cubicTo(108, 37.5, 118, 39.5, 123, 43.2)
      ..cubicTo(125, 44.8, 124.2, 47.6, 120.5, 48.6)
      ..cubicTo(114, 50.2, 106, 49.6, 100.5, 47.5)
      ..cubicTo(99, 45.2, 99.5, 40.5, 101, 38)
      ..close();
    canvas.drawPath(
      billPath,
      Paint()
        ..shader = LinearGradient(
          begin: const Alignment(-0.8, -1.0),
          end: const Alignment(0.8, 1.0),
          colors: [light.billTop, light.billMid, light.billDark],
          stops: const [0.0, 0.5, 1.0],
        ).createShader(billRect),
    );

    // 喙背高光
    canvas.drawPath(
      Path()
        ..moveTo(105, 40)
        ..cubicTo(111, 39.8, 117, 41, 120.5, 43),
      Paint()
        ..color = const Color(0xFFFFF7ED).withValues(alpha: 0.75)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.4
        ..strokeCap = StrokeCap.round,
    );

    // 嘴缝暗线
    canvas.drawPath(
      Path()
        ..moveTo(102, 45.2)
        ..cubicTo(109, 46.4, 117, 46.2, 122.5, 45.2),
      Paint()
        ..color = light.billDark.withValues(alpha: 0.75)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.05
        ..strokeCap = StrokeCap.round,
    );

    // 喙尖高光点
    canvas.drawOval(
      Rect.fromCenter(center: const Offset(122, 44.8), width: 3.2, height: 2.2),
      Paint()..color = light.billTop.withValues(alpha: 0.65),
    );

    // 鼻孔
    canvas.save();
    canvas.translate(109.5, 42);
    canvas.rotate(8 * math.pi / 180);
    canvas.drawOval(
      Rect.fromCenter(center: Offset.zero, width: 3.2, height: 1.8),
      Paint()..color = light.billDark.withValues(alpha: 0.72),
    );
    canvas.restore();

    // 喙根与脸颊衔接毛边
    canvas.drawPath(
      Path()
        ..moveTo(100.5, 38.5)
        ..cubicTo(99.5, 41.5, 99.5, 45, 101, 47.5),
      Paint()
        ..color = light.bodyMid.withValues(alpha: 0.85)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.8
        ..strokeCap = StrokeCap.round,
    );

    // 多层眼眸（带自然眨眼动画）
    final eyeScaleY = isReflection ? 1.0 : _blinkScaleY(elapsedSec);
    canvas.save();
    canvas.translate(93.5, 36.5);
    canvas.scale(1.0, eyeScaleY);
    canvas.translate(-93.5, -36.5);

    canvas.drawCircle(
      const Offset(93.5, 36.5),
      5.3,
      Paint()..color = light.bodyShadow.withValues(alpha: 0.32),
    );
    canvas.drawCircle(
      const Offset(93.5, 36.5),
      4.3,
      Paint()..color = const Color(0xFF1C1917),
    );
    canvas.drawCircle(
      const Offset(93.2, 37.2),
      3.1,
      Paint()..color = const Color(0xFF451A03).withValues(alpha: 0.55),
    );
    canvas.drawCircle(
      const Offset(93.5, 36.5),
      2.2,
      Paint()..color = const Color(0xFF09090B),
    );

    canvas.save();
    canvas.translate(94.9, 34.9);
    canvas.rotate(-22 * math.pi / 180);
    canvas.drawOval(
      Rect.fromCenter(center: Offset.zero, width: 2.9, height: 2.2),
      Paint()..color = light.eyeReflect,
    );
    canvas.restore();

    canvas.drawCircle(
      const Offset(92.1, 38.1),
      0.65,
      Paint()..color = Colors.white.withValues(alpha: 0.76),
    );

    canvas.restore();
  }

  @override
  void paint(Canvas canvas, Size size) {
    drawDuck(
      canvas,
      size,
      timeMode: timeMode,
      inWater: inWater,
      isReflection: isReflection,
      elapsedSec: elapsedSec,
    );
  }

  @override
  bool shouldRepaint(covariant RealisticDuckPainter oldDelegate) =>
      oldDelegate.timeMode != timeMode ||
      oldDelegate.inWater != inWater ||
      oldDelegate.isReflection != isReflection ||
      oldDelegate.elapsedSec != elapsedSec;
}

/// 写实小黄鸭动态水波纹倒影绘制器（对齐 SVG feTurbulence + feDisplacementMap + 纵向渐隐遮罩）
class DuckReflectionPainter extends CustomPainter {
  final TimeMode timeMode;
  final double elapsedSec;

  const DuckReflectionPainter({
    required this.timeMode,
    required this.elapsedSec,
  });

  @override
  void paint(Canvas canvas, Size size) {
    // 整层半透明 + 微模糊 + 纵向渐隐遮罩（0..76% 自吃水线向下渐淡至透明）
    canvas.saveLayer(
      Offset.zero & size,
      Paint()
        ..color = Colors.white.withValues(alpha: 0.42)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 0.7),
    );

    // 使用 16 条水平微切片叠加双频正弦位移，模拟 SVG feTurbulence 水波扭曲
    const slices = 16;
    final sliceH = size.height / slices;
    for (var i = 0; i < slices; i++) {
      final top = i * sliceH;
      final wave =
          math.sin(elapsedSec * 2.1 + i * 0.65) * 2.0 +
          math.cos(elapsedSec * 1.45 - i * 0.95) * 1.1;
      // 越远离吃水线（向下）扭曲幅度略大
      final amp = 0.35 + (i / slices) * 1.25;

      canvas.save();
      canvas.clipRect(Rect.fromLTWH(0, top, size.width, sliceH + 0.6));
      canvas.translate(wave * amp, size.height * 0.84);
      canvas.scale(1.0, -1.0);
      RealisticDuckPainter.drawDuck(
        canvas,
        size,
        timeMode: timeMode,
        inWater: false,
        isReflection: true,
        elapsedSec: elapsedSec,
        withDropShadow: false,
      );
      canvas.restore();
    }

    // 底部渐隐 maskImage: linear-gradient(to bottom, 0.88 0%, 0 76%)
    canvas.drawRect(
      Offset.zero & size,
      Paint()
        ..blendMode = BlendMode.dstIn
        ..shader = const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [
            Color.fromRGBO(0, 0, 0, 0.88),
            Color.fromRGBO(0, 0, 0, 0.0),
          ],
          stops: [0.0, 0.76],
        ).createShader(Offset.zero & size),
    );

    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant DuckReflectionPainter oldDelegate) =>
      oldDelegate.timeMode != timeMode || oldDelegate.elapsedSec != elapsedSec;
}
