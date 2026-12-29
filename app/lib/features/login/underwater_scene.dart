import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';

/// 鹅卵石数据结构
class StoneData {
  final double nx;
  final double ny;
  final double rx;
  final double ry;
  final double rotation;
  final Color baseColor;
  final Color highlightColor;
  final Color shadowColor;
  final bool hasMoss;

  const StoneData({
    required this.nx,
    required this.ny,
    required this.rx,
    required this.ry,
    required this.rotation,
    required this.baseColor,
    required this.highlightColor,
    required this.shadowColor,
    required this.hasMoss,
  });
}

/// 单片水草叶片数据
class WeedBladeData {
  final double angleOffset;
  final double length;
  final double width;
  final double phase;
  final double swayAmp;
  final Color color;

  const WeedBladeData({
    required this.angleOffset,
    required this.length,
    required this.width,
    required this.phase,
    required this.swayAmp,
    required this.color,
  });
}

/// 成簇水草数据
class WeedClusterData {
  final double nx;
  final double ny;
  final List<WeedBladeData> blades;

  const WeedClusterData({
    required this.nx,
    required this.ny,
    required this.blades,
  });
}

/// 锦鲤/金鱼花色类型
enum FishVariant { orange, calico, gold }

/// 金鱼动态数据
class GoldfishData {
  double x;
  double y;
  double angle;
  final double baseSpeed;
  final double turnSpeed;
  final double size;
  final double phase;
  final double tailFreq;
  final FishVariant variant;
  double boost;

  GoldfishData({
    required this.x,
    required this.y,
    required this.angle,
    required this.baseSpeed,
    required this.turnSpeed,
    required this.size,
    required this.phase,
    required this.tailFreq,
    required this.variant,
    this.boost = 0,
  });
}

/// 上升微气泡数据
class BubbleData {
  double x;
  double y;
  final double radius;
  final double speed;
  final double phase;
  final double alpha;

  BubbleData({
    required this.x,
    required this.y,
    required this.radius,
    required this.speed,
    required this.phase,
    required this.alpha,
  });
}

/// 睡莲花朵配色
enum LotusFlowerColor { pink, cream }

/// 漂浮荷叶与睡莲数据
class LotusPadData {
  final double nx;
  final double ny;
  final double radius;
  final double rotation;
  final double phase;
  final double notchAngle;
  final bool hasFlower;
  final LotusFlowerColor flowerColor;
  double driftX;
  double driftY;

  LotusPadData({
    required this.nx,
    required this.ny,
    required this.radius,
    required this.rotation,
    required this.phase,
    required this.notchAngle,
    required this.hasFlower,
    required this.flowerColor,
    this.driftX = 0,
    this.driftY = 0,
  });
}

/// 湖面昼夜氛围微粒数据（日间花粉 / 黄昏暖光尘 / 夜间萤火虫）
class AmbientParticleData {
  double x;
  double y;
  final double vx;
  final double vy;
  final double size;
  final double phase;
  final double twinkleSpeed;

  AmbientParticleData({
    required this.x,
    required this.y,
    required this.vx,
    required this.vy,
    required this.size,
    required this.phase,
    required this.twinkleSpeed,
  });
}

/// 完整水下与水面生态场景（1:1 复刻 frontend/src/scene/underwaterScene.ts）
class UnderwaterScene {
  final List<StoneData> stones;
  final List<WeedClusterData> weeds;
  final List<GoldfishData> fishes;
  final List<BubbleData> bubbles;
  final List<LotusPadData> lotusPads;
  final List<AmbientParticleData> particles;

  UnderwaterScene({
    required this.stones,
    required this.weeds,
    required this.fishes,
    required this.bubbles,
    required this.lotusPads,
    required this.particles,
  });

  /// 初始化默认湖底生态与水面荷叶微粒
  factory UnderwaterScene.create() {
    const stones = [
      StoneData(nx: 0.1, ny: 0.84, rx: 46, ry: 30, rotation: 0.25, baseColor: Color(0xFF4A5550), highlightColor: Color(0xFF76847B), shadowColor: Color(0xFF1F2926), hasMoss: true),
      StoneData(nx: 0.16, ny: 0.9, rx: 32, ry: 21, rotation: -0.35, baseColor: Color(0xFF5C5850), highlightColor: Color(0xFF8B8579), shadowColor: Color(0xFF272622), hasMoss: false),
      StoneData(nx: 0.07, ny: 0.65, rx: 28, ry: 19, rotation: 0.6, baseColor: Color(0xFF485258), highlightColor: Color(0xFF6F7C84), shadowColor: Color(0xFF1C2327), hasMoss: true),
      StoneData(nx: 0.24, ny: 0.78, rx: 22, ry: 15, rotation: 0.1, baseColor: Color(0xFF635D54), highlightColor: Color(0xFF91897C), shadowColor: Color(0xFF2B2824), hasMoss: false),
      StoneData(nx: 0.33, ny: 0.89, rx: 38, ry: 24, rotation: -0.18, baseColor: Color(0xFF4E5954), highlightColor: Color(0xFF788880), shadowColor: Color(0xFF202926), hasMoss: true),
      StoneData(nx: 0.41, ny: 0.93, rx: 24, ry: 16, rotation: 0.42, baseColor: Color(0xFF5C635F), highlightColor: Color(0xFF88918B), shadowColor: Color(0xFF252B29), hasMoss: false),
      StoneData(nx: 0.56, ny: 0.86, rx: 34, ry: 22, rotation: -0.28, baseColor: Color(0xFF525852), highlightColor: Color(0xFF7F877D), shadowColor: Color(0xFF222722), hasMoss: true),
      StoneData(nx: 0.64, ny: 0.92, rx: 20, ry: 14, rotation: 0.5, baseColor: Color(0xFF665F55), highlightColor: Color(0xFF948B7E), shadowColor: Color(0xFF2D2924), hasMoss: false),
      StoneData(nx: 0.78, ny: 0.83, rx: 50, ry: 32, rotation: -0.22, baseColor: Color(0xFF47534E), highlightColor: Color(0xFF70827A), shadowColor: Color(0xFF1C2421), hasMoss: true),
      StoneData(nx: 0.86, ny: 0.89, rx: 35, ry: 22, rotation: 0.3, baseColor: Color(0xFF5C584F), highlightColor: Color(0xFF8C8679), shadowColor: Color(0xFF262420), hasMoss: false),
      StoneData(nx: 0.92, ny: 0.72, rx: 30, ry: 20, rotation: -0.5, baseColor: Color(0xFF4B5759), highlightColor: Color(0xFF728285), shadowColor: Color(0xFF1E2527), hasMoss: true),
      StoneData(nx: 0.82, ny: 0.56, rx: 24, ry: 16, rotation: 0.18, baseColor: Color(0xFF555D59), highlightColor: Color(0xFF808B85), shadowColor: Color(0xFF232826), hasMoss: false),
      StoneData(nx: 0.29, ny: 0.54, rx: 20, ry: 13, rotation: -0.4, baseColor: Color(0xFF525A57), highlightColor: Color(0xFF7A8681), shadowColor: Color(0xFF212725), hasMoss: false),
      StoneData(nx: 0.68, ny: 0.62, rx: 26, ry: 17, rotation: 0.32, baseColor: Color(0xFF4C5752), highlightColor: Color(0xFF75857D), shadowColor: Color(0xFF1F2623), hasMoss: true),
      StoneData(nx: 0.48, ny: 0.68, rx: 19, ry: 13, rotation: -0.15, baseColor: Color(0xFF5F5B53), highlightColor: Color(0xFF8C867A), shadowColor: Color(0xFF282622), hasMoss: false),
    ];

    const weedAnchors = [
      (nx: 0.08, ny: 0.88, count: 8, scale: 1.15),
      (nx: 0.14, ny: 0.72, count: 6, scale: 0.95),
      (nx: 0.22, ny: 0.94, count: 7, scale: 1.05),
      (nx: 0.36, ny: 0.95, count: 6, scale: 0.9),
      (nx: 0.58, ny: 0.92, count: 6, scale: 0.88),
      (nx: 0.76, ny: 0.89, count: 8, scale: 1.12),
      (nx: 0.88, ny: 0.93, count: 7, scale: 1.05),
      (nx: 0.93, ny: 0.68, count: 6, scale: 0.9),
      (nx: 0.06, ny: 0.52, count: 5, scale: 0.78),
    ];

    const weedPalette = [
      Color.fromRGBO(20, 88, 62, 0.82),
      Color.fromRGBO(30, 114, 76, 0.78),
      Color.fromRGBO(44, 136, 88, 0.72),
      Color.fromRGBO(16, 68, 50, 0.85),
    ];

    final weeds = <WeedClusterData>[];
    for (var c = 0; c < weedAnchors.length; c++) {
      final anchor = weedAnchors[c];
      final blades = <WeedBladeData>[];
      for (var i = 0; i < anchor.count; i++) {
        final spread = (i / math.max(anchor.count - 1, 1) - 0.5) * 1.15;
        blades.add(
          WeedBladeData(
            angleOffset: spread,
            length: (62 + ((c * 19 + i * 29) % 58)) * anchor.scale,
            width: (5.5 + ((i * 3) % 4)) * anchor.scale,
            phase: c * 1.3 + i * 0.75,
            swayAmp: 12 + ((c * 7 + i * 11) % 14),
            color: weedPalette[(c + i) % weedPalette.length],
          ),
        );
      }
      weeds.add(WeedClusterData(nx: anchor.nx, ny: anchor.ny, blades: blades));
    }

    const variants = [
      FishVariant.orange,
      FishVariant.calico,
      FishVariant.gold,
      FishVariant.orange,
      FishVariant.calico,
      FishVariant.gold,
      FishVariant.orange,
      FishVariant.calico,
    ];

    final fishes = List.generate(variants.length, (i) {
      final baseSpeed = 0.02 + (i % 3) * 0.006;
      return GoldfishData(
        x: 0.14 + ((i * 0.115) % 0.74),
        y: 0.32 + ((i * 0.105) % 0.54),
        angle: (i * 1.05) % (math.pi * 2),
        baseSpeed: baseSpeed,
        turnSpeed: 0.34 + (i % 4) * 0.11,
        size: 14 + (i % 3) * 4.5,
        phase: i * 1.7,
        tailFreq: 5.2 + (i % 3) * 1.25,
        variant: variants[i],
      );
    });

    final bubbles = List.generate(18, (i) {
      return BubbleData(
        x: 0.08 + ((i * 0.052) % 0.84),
        y: 0.35 + ((i * 0.17) % 0.62),
        radius: 1.4 + (i % 4) * 0.7,
        speed: 0.022 + (i % 5) * 0.008,
        phase: i * 1.2,
        alpha: 0.22 + (i % 3) * 0.1,
      );
    });

    final lotusPads = [
      LotusPadData(nx: 0.09, ny: 0.83, radius: 42, rotation: 0.6, phase: 0.2, notchAngle: 0.35, hasFlower: true, flowerColor: LotusFlowerColor.pink),
      LotusPadData(nx: 0.16, ny: 0.88, radius: 28, rotation: 2.1, phase: 1.4, notchAngle: 0.28, hasFlower: false, flowerColor: LotusFlowerColor.pink),
      LotusPadData(nx: 0.05, ny: 0.74, radius: 24, rotation: -0.9, phase: 2.5, notchAngle: 0.32, hasFlower: false, flowerColor: LotusFlowerColor.cream),
      LotusPadData(nx: 0.89, ny: 0.78, radius: 46, rotation: 2.8, phase: 0.8, notchAngle: 0.36, hasFlower: true, flowerColor: LotusFlowerColor.cream),
      LotusPadData(nx: 0.82, ny: 0.85, radius: 30, rotation: 1.2, phase: 2.1, notchAngle: 0.3, hasFlower: false, flowerColor: LotusFlowerColor.pink),
      LotusPadData(nx: 0.94, ny: 0.66, radius: 22, rotation: -1.8, phase: 3.1, notchAngle: 0.3, hasFlower: false, flowerColor: LotusFlowerColor.pink),
      LotusPadData(nx: 0.08, ny: 0.22, radius: 30, rotation: 0.3, phase: 1.9, notchAngle: 0.3, hasFlower: false, flowerColor: LotusFlowerColor.cream),
      LotusPadData(nx: 0.91, ny: 0.26, radius: 26, rotation: -2.2, phase: 0.4, notchAngle: 0.32, hasFlower: false, flowerColor: LotusFlowerColor.pink),
    ];

    final particles = List.generate(24, (i) {
      return AmbientParticleData(
        x: (i * 0.137 + 0.06) % 1.0,
        y: (i * 0.291 + 0.1) % 1.0,
        vx: math.sin(i * 3.1) * 0.008,
        vy: math.cos(i * 2.7) * 0.006 - 0.003,
        size: 1.6 + (i % 3) * 0.9,
        phase: i * 0.9,
        twinkleSpeed: 1.4 + (i % 5) * 0.45,
      );
    });

    return UnderwaterScene(
      stones: stones,
      weeds: weeds,
      fishes: fishes,
      bubbles: bubbles,
      lotusPads: lotusPads,
      particles: particles,
    );
  }

  /// 点击湖面时惊扰附近金鱼并轻轻推开附近荷叶
  void disturbAt(double clickNx, double clickNy, {double strength = 1.0}) {
    if (strength < 0.65) return;
    final rng = math.Random();

    for (final fish in fishes) {
      final dx = fish.x - clickNx;
      final dy = fish.y - clickNy;
      final dist = math.sqrt(dx * dx + dy * dy);
      if (dist < 0.24 && dist > 0.001) {
        fish.angle = math.atan2(dy, dx) + (rng.nextDouble() - 0.5) * 0.45;
        fish.boost = math.min(1.0, fish.boost + (1.0 - dist / 0.24) * 1.0);
      }
    }

    for (final pad in lotusPads) {
      final dx = pad.nx - clickNx;
      final dy = pad.ny - clickNy;
      final dist = math.sqrt(dx * dx + dy * dy);
      if (dist < 0.22 && dist > 0.001) {
        final push = (1.0 - dist / 0.22) * 14 * strength;
        pad.driftX += (dx / dist) * push;
        pad.driftY += (dy / dist) * push;
      }
    }
  }

  /// 更新金鱼游动、气泡上升、荷叶回弹与氛围粒子漂移
  void step(double elapsedSec, double dt, double width, double height) {
    final safeW = math.max(width, 1.0);
    final safeH = math.max(height, 1.0);
    final aspect = safeW / safeH;

    for (final fish in fishes) {
      fish.boost = math.max(0.0, fish.boost - dt * 1.25);
      final currentSpeed = fish.baseSpeed * (1.0 + fish.boost * 2.4);

      fish.angle += math.sin(elapsedSec * fish.turnSpeed + fish.phase) * 0.42 * dt +
          math.cos(elapsedSec * 0.24 + fish.phase * 1.6) * 0.25 * dt;

      var vx = math.cos(fish.angle);
      var vy = math.sin(fish.angle);
      if (fish.x < 0.08) vx += 1.8 * dt;
      if (fish.x > 0.92) vx -= 1.8 * dt;
      if (fish.y < 0.22) vy += 1.8 * dt;
      if (fish.y > 0.9) vy -= 1.8 * dt;

      fish.angle = math.atan2(vy, vx);
      fish.x = (fish.x +
              (math.cos(fish.angle) * currentSpeed * dt) /
                  math.max(aspect * 0.65, 0.7))
          .clamp(0.04, 0.96);
      fish.y = (fish.y + math.sin(fish.angle) * currentSpeed * dt)
          .clamp(0.18, 0.94);
    }

    for (final b in bubbles) {
      b.y -= b.speed * dt;
      if (b.y < 0.14) {
        b.y = 0.96;
        b.x = (b.x + 0.17) % 0.88 + 0.06;
      }
    }

    final damping = math.pow(0.18, dt).toDouble();
    for (final pad in lotusPads) {
      pad.driftX *= damping;
      pad.driftY *= damping;
    }

    for (final p in particles) {
      p.x += (p.vx + math.sin(elapsedSec * 0.45 + p.phase) * 0.004) * dt;
      p.y += (p.vy + math.cos(elapsedSec * 0.38 + p.phase) * 0.003) * dt;
      if (p.x < -0.04) p.x = 1.04;
      if (p.x > 1.04) p.x = -0.04;
      if (p.y < -0.04) p.y = 1.04;
      if (p.y > 1.04) p.y = -0.04;
    }
  }

  /// 绘制静态湖底缓存（沙床渐变 + 鹅卵石与青苔）
  void paintStaticPondBed(Canvas canvas, double width, double height) {
    final bedPaint = Paint()
      ..shader = const LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          Color(0xFF0A2536),
          Color(0xFF123E4E),
          Color(0xFF1D4F58),
        ],
        stops: [0.0, 0.45, 1.0],
      ).createShader(Rect.fromLTWH(0, 0, width, height));
    canvas.drawRect(Rect.fromLTWH(0, 0, width, height), bedPaint);

    final scaleFactor = (width / 1150.0).clamp(0.65, 1.2);

    for (final stone in stones) {
      final sx = stone.nx * width;
      final sy = stone.ny * height;
      final rx = stone.rx * scaleFactor;
      final ry = stone.ry * scaleFactor;

      canvas.save();
      canvas.translate(sx, sy);
      canvas.rotate(stone.rotation);

      // 投影
      canvas.drawOval(
        Rect.fromCenter(
          center: Offset(rx * 0.12, ry * 0.22),
          width: rx * 2.12,
          height: ry * 1.96,
        ),
        Paint()..color = const Color.fromRGBO(5, 18, 26, 0.42),
      );

      // 石体渐变
      final stoneRect = Rect.fromCenter(
        center: Offset.zero,
        width: rx * 2,
        height: ry * 2,
      );
      canvas.drawOval(
        stoneRect,
        Paint()
          ..shader = RadialGradient(
            center: const Alignment(-0.28, -0.3),
            radius: 1.15,
            colors: [
              stone.highlightColor,
              stone.baseColor,
              stone.shadowColor,
            ],
            stops: const [0.0, 0.55, 1.0],
          ).createShader(stoneRect),
      );

      // 青苔点缀
      if (stone.hasMoss) {
        canvas.save();
        canvas.translate(-rx * 0.18, -ry * 0.18);
        canvas.rotate(0.3);
        canvas.drawOval(
          Rect.fromCenter(
            center: Offset.zero,
            width: rx * 1.12,
            height: ry * 0.88,
          ),
          Paint()..color = const Color.fromRGBO(42, 112, 74, 0.45),
        );
        canvas.restore();
      }

      canvas.restore();
    }
  }

  /// 绘制动态水下生态（复用静态湖底缓存 → 摇曳水草 → 锦鲤金鱼 → 上升气泡）
  void paintUnderwaterDynamic(
    Canvas canvas,
    double width,
    double height,
    double elapsedSec, {
    ui.Image? staticBedImage,
  }) {
    if (staticBedImage != null) {
      canvas.drawImageRect(
        staticBedImage,
        Rect.fromLTWH(
          0,
          0,
          staticBedImage.width.toDouble(),
          staticBedImage.height.toDouble(),
        ),
        Rect.fromLTWH(0, 0, width, height),
        Paint()..filterQuality = FilterQuality.low,
      );
    } else {
      paintStaticPondBed(canvas, width, height);
    }

    final scaleFactor = (width / 1150.0).clamp(0.65, 1.2);

    // 1. 随水流柔顺摆动的成簇水草
    for (final cluster in weeds) {
      final baseX = cluster.nx * width;
      final baseY = cluster.ny * height;

      for (final blade in cluster.blades) {
        final len = blade.length * scaleFactor;
        final w = blade.width * scaleFactor;
        final sway1 = math.sin(elapsedSec * 1.35 + blade.phase) *
            blade.swayAmp *
            scaleFactor;
        final sway2 = math.cos(elapsedSec * 0.9 + blade.phase * 1.4) *
            (blade.swayAmp * 0.45) *
            scaleFactor;

        final tipX =
            baseX + math.sin(blade.angleOffset) * len * 0.6 + sway1 + sway2;
        final tipY = baseY - math.cos(blade.angleOffset) * len;
        final ctrlX =
            baseX + math.sin(blade.angleOffset) * len * 0.28 + sway1 * 0.48;
        final ctrlY = baseY - math.cos(blade.angleOffset) * len * 0.52;

        final path = Path()
          ..moveTo(baseX - w * 0.5, baseY)
          ..quadraticBezierTo(ctrlX - w * 0.35, ctrlY, tipX, tipY)
          ..quadraticBezierTo(ctrlX + w * 0.35, ctrlY, baseX + w * 0.5, baseY)
          ..close();
        canvas.drawPath(path, Paint()..color = blade.color);
      }
    }

    // 2. 水中游动的锦鲤金鱼
    for (final fish in fishes) {
      _drawGoldfish(canvas, fish, width, height, elapsedSec);
    }

    // 3. 上升的柔和微气泡
    final strokePaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = math.max(0.8, scaleFactor * 0.8);
    final fillPaint = Paint()..style = PaintingStyle.fill;

    for (final b in bubbles) {
      final bx = (b.x + math.sin(elapsedSec * 1.4 + b.phase) * 0.008) * width;
      final by = b.y * height;
      final br = b.radius * scaleFactor;
      strokePaint.color = Color.fromRGBO(224, 247, 255, b.alpha);
      canvas.drawCircle(Offset(bx, by), br, strokePaint);
      fillPaint.color = Color.fromRGBO(255, 255, 255, b.alpha * 0.7);
      canvas.drawCircle(Offset(bx - br * 0.3, by - br * 0.3), br * 0.28, fillPaint);
    }
  }

  /// 绘制一条写实俯视金鱼/锦鲤
  void _drawGoldfish(
    Canvas canvas,
    GoldfishData fish,
    double width,
    double height,
    double elapsedSec,
  ) {
    final px = fish.x * width;
    final py = fish.y * height;
    final s = fish.size * (width / 1100.0).clamp(0.75, 1.25);
    final tailWag =
        math.sin(elapsedSec * (fish.tailFreq + fish.boost * 9.0) + fish.phase);
    final midWag = tailWag * 0.24 * s;
    final finWag = tailWag * 0.56 * s;

    // 鱼影
    canvas.save();
    canvas.translate(px + s * 0.65, py + s * 0.85);
    canvas.rotate(fish.angle);
    canvas.drawOval(
      Rect.fromCenter(center: Offset.zero, width: s * 2.1, height: s * 0.68),
      Paint()..color = const Color.fromRGBO(4, 18, 28, 0.26),
    );
    canvas.restore();

    // 鱼体
    canvas.save();
    canvas.translate(px, py);
    canvas.rotate(fish.angle);

    final finColor = switch (fish.variant) {
      FishVariant.calico => const Color.fromRGBO(255, 245, 238, 0.7),
      FishVariant.gold => const Color.fromRGBO(254, 240, 138, 0.7),
      FishVariant.orange => const Color.fromRGBO(255, 168, 92, 0.68),
    };
    final finPaint = Paint()..color = finColor;

    // 胸鳍
    final pecSway = math.sin(elapsedSec * 4.2 + fish.phase) * 0.2;
    canvas.save();
    canvas.translate(s * 0.15, -s * 0.42);
    canvas.rotate(-0.55 + pecSway);
    canvas.drawOval(
      Rect.fromCenter(center: Offset.zero, width: s * 0.92, height: s * 0.36),
      finPaint,
    );
    canvas.restore();

    canvas.save();
    canvas.translate(s * 0.15, s * 0.42);
    canvas.rotate(0.55 - pecSway);
    canvas.drawOval(
      Rect.fromCenter(center: Offset.zero, width: s * 0.92, height: s * 0.36),
      finPaint,
    );
    canvas.restore();

    // 飘逸双叶纱尾鳍
    final tailPath = Path()
      ..moveTo(-s * 0.82, midWag * 0.55)
      ..quadraticBezierTo(-s * 1.48, finWag - s * 0.52, -s * 2.02, finWag - s * 0.34)
      ..quadraticBezierTo(-s * 1.62, finWag * 0.8, -s * 1.56, finWag * 0.85)
      ..quadraticBezierTo(-s * 1.62, finWag * 0.9, -s * 2.02, finWag + s * 0.34)
      ..quadraticBezierTo(-s * 1.48, finWag + s * 0.52, -s * 0.82, midWag * 0.55)
      ..close();
    canvas.drawPath(tailPath, finPaint);

    // 鱼身主体渐变
    final bodyColors = switch (fish.variant) {
      FishVariant.orange => const [
          Color(0xFFFF9F4D),
          Color(0xFFF24B24),
          Color(0xFFC92A14),
        ],
      FishVariant.gold => const [
          Color(0xFFFEF08A),
          Color(0xFFF59E0B),
          Color(0xFFD97706),
        ],
      FishVariant.calico => const [
          Color(0xFFFFF7ED),
          Color(0xFFF8FAFC),
          Color(0xFFE2E8F0),
        ],
    };

    final bodyPath = Path()
      ..moveTo(s * 0.98, 0)
      ..cubicTo(s * 0.85, -s * 0.44, -s * 0.1, -s * 0.38, -s * 0.98, midWag * 0.62)
      ..cubicTo(-s * 0.1, s * 0.38, s * 0.85, s * 0.44, s * 0.98, 0)
      ..close();

    canvas.drawPath(
      bodyPath,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.centerRight,
          end: Alignment.centerLeft,
          colors: bodyColors,
          stops: const [0.0, 0.45, 1.0],
        ).createShader(Rect.fromLTWH(-s, -s * 0.5, s * 2, s)),
    );

    // 红白锦鲤斑纹
    if (fish.variant == FishVariant.calico) {
      final spotPaint = Paint()..color = const Color(0xFFE11D48);
      canvas.save();
      canvas.translate(s * 0.45, -s * 0.04);
      canvas.rotate(0.2);
      canvas.drawOval(
        Rect.fromCenter(center: Offset.zero, width: s * 0.6, height: s * 0.44),
        spotPaint,
      );
      canvas.restore();

      canvas.save();
      canvas.translate(-s * 0.22, midWag * 0.2 + s * 0.05);
      canvas.rotate(-0.3);
      canvas.drawOval(
        Rect.fromCenter(center: Offset.zero, width: s * 0.52, height: s * 0.32),
        spotPaint,
      );
      canvas.restore();
    }

    // 背脊柔和反光
    final spinePath = Path()
      ..moveTo(s * 0.65, 0)
      ..quadraticBezierTo(0, midWag * 0.15, -s * 0.65, midWag * 0.42);
    canvas.drawPath(
      spinePath,
      Paint()
        ..color = const Color.fromRGBO(255, 255, 255, 0.45)
        ..style = PaintingStyle.stroke
        ..strokeWidth = math.max(1.2, s * 0.1)
        ..strokeCap = StrokeCap.round,
    );

    // 鱼眼细节
    final eyePaint = Paint()..color = const Color(0xFF0F172A);
    final eyeR = math.max(1.2, s * 0.085);
    canvas.drawCircle(Offset(s * 0.68, -s * 0.19), eyeR, eyePaint);
    canvas.drawCircle(Offset(s * 0.68, s * 0.19), eyeR, eyePaint);

    canvas.restore();
  }

  /// 绘制覆盖在湖面之上的荷叶睡莲与昼夜氛围微粒
  void paintSurfaceOverlay(
    Canvas canvas,
    double width,
    double height,
    double elapsedSec,
    TimeMode timeMode,
  ) {
    final scaleFactor = (width / 1280.0).clamp(0.68, 1.18);

    // 1. 漂浮荷叶与睡莲
    for (final pad in lotusPads) {
      _drawLotusPad(canvas, pad, width, height, elapsedSec, scaleFactor, timeMode);
    }

    // 2. 氛围粒子（柔和径向渐变光晕，无硬边阶梯）
    final (r, g, b) = switch (timeMode) {
      TimeMode.night => (217, 255, 138), // 萤火虫黄绿微光
      TimeMode.dusk => (255, 206, 130), // 黄昏暖光尘
      TimeMode.day => (255, 251, 224), // 日间花粉微光
    };

    final pPaint = Paint()..style = PaintingStyle.fill;
    for (final p in particles) {
      final twinkle =
          0.45 + 0.55 * math.sin(elapsedSec * p.twinkleSpeed + p.phase);
      final alpha = switch (timeMode) {
        TimeMode.night => 0.25 + twinkle * 0.7,
        TimeMode.dusk => 0.16 + twinkle * 0.48,
        TimeMode.day => 0.12 + twinkle * 0.3,
      };
      final px = p.x * width;
      final py = p.y * height;
      final radius =
          p.size * scaleFactor * (timeMode == TimeMode.night ? 1.4 : 1.0);
      final haloR = radius * 4.8;
      final center = Offset(px, py);

      pPaint.shader = RadialGradient(
        colors: [
          Color.fromRGBO(255, 255, 255, math.min(1.0, alpha * 0.95)),
          Color.fromRGBO(r, g, b, alpha * 0.42),
          Color.fromRGBO(r, g, b, alpha * 0.14),
          Color.fromRGBO(r, g, b, 0.0),
        ],
        stops: const [0.0, 0.22, 0.55, 1.0],
      ).createShader(Rect.fromCircle(center: center, radius: haloR));
      canvas.drawCircle(center, haloR, pPaint);
    }
    pPaint.shader = null;
  }

  /// 绘制单枚荷叶（水下投影 + 径向渐变 + 叶脉 + 高光缘 + 可选双层盛开睡莲）
  void _drawLotusPad(
    Canvas canvas,
    LotusPadData pad,
    double width,
    double height,
    double elapsedSec,
    double scaleFactor,
    TimeMode timeMode,
  ) {
    final swayX = math.sin(elapsedSec * 0.65 + pad.phase) * 4 + pad.driftX;
    final swayY = math.cos(elapsedSec * 0.55 + pad.phase) * 3 + pad.driftY;
    final rot = pad.rotation + math.sin(elapsedSec * 0.35 + pad.phase) * 0.05;
    final px = pad.nx * width + swayX;
    final py = pad.ny * height + swayY;
    final r = pad.radius * scaleFactor;
    final sweep = math.pi * 2 - pad.notchAngle;
    final start = pad.notchAngle * 0.5;

    final padRect = Rect.fromCircle(center: Offset.zero, radius: r);

    // 1. 水下投影
    canvas.save();
    canvas.translate(px + 6 * scaleFactor, py + 9 * scaleFactor);
    canvas.rotate(rot);
    final shadowPath = Path()
      ..moveTo(0, 0)
      ..arcTo(padRect, start, sweep, false)
      ..close();
    canvas.drawPath(
      shadowPath,
      Paint()
        ..color = timeMode == TimeMode.night
            ? const Color.fromRGBO(2, 8, 18, 0.46)
            : const Color.fromRGBO(6, 30, 38, 0.34),
    );
    canvas.restore();

    // 2. 荷叶本体
    canvas.save();
    canvas.translate(px, py);
    canvas.rotate(rot);

    final leafColors = switch (timeMode) {
      TimeMode.day => const [
          Color.fromRGBO(92, 178, 108, 0.92),
          Color.fromRGBO(42, 128, 72, 0.92),
          Color.fromRGBO(22, 82, 48, 0.92),
        ],
      TimeMode.dusk => const [
          Color.fromRGBO(116, 134, 82, 0.88),
          Color.fromRGBO(54, 84, 58, 0.9),
          Color.fromRGBO(28, 46, 38, 0.92),
        ],
      TimeMode.night => const [
          Color.fromRGBO(48, 92, 84, 0.86),
          Color.fromRGBO(20, 52, 54, 0.9),
          Color.fromRGBO(10, 26, 32, 0.92),
        ],
    };

    final leafPath = Path()
      ..moveTo(0, 0)
      ..arcTo(padRect, start, sweep, false)
      ..close();

    canvas.drawPath(
      leafPath,
      Paint()
        ..shader = RadialGradient(
          center: const Alignment(-0.22, -0.22),
          radius: 1.05,
          colors: leafColors,
          stops: const [0.0, 0.65, 1.0],
        ).createShader(padRect),
    );

    // 辐射叶脉
    final veinPaint = Paint()
      ..color = timeMode == TimeMode.night
          ? const Color.fromRGBO(148, 210, 198, 0.18)
          : const Color.fromRGBO(218, 252, 210, 0.26)
      ..strokeWidth = math.max(0.8, scaleFactor * 0.9);
    for (var i = 0; i < 9; i++) {
      final a = pad.notchAngle * 0.7 +
          ((math.pi * 2 - pad.notchAngle * 1.4) * i) / 8.0;
      canvas.drawLine(
        Offset.zero,
        Offset(math.cos(a) * r * 0.88, math.sin(a) * r * 0.88),
        veinPaint,
      );
    }

    // 叶缘高光
    final rimPaint = Paint()
      ..color = switch (timeMode) {
        TimeMode.night => const Color.fromRGBO(186, 230, 253, 0.2),
        TimeMode.dusk => const Color.fromRGBO(253, 186, 116, 0.28),
        TimeMode.day => const Color.fromRGBO(236, 253, 245, 0.36),
      }
      ..style = PaintingStyle.stroke
      ..strokeWidth = math.max(1.0, scaleFactor * 1.2);
    canvas.drawArc(
      Rect.fromCircle(center: Offset.zero, radius: math.max(1.0, r - 0.5)),
      pad.notchAngle * 0.55,
      math.pi * 2 - pad.notchAngle * 1.1,
      false,
      rimPaint,
    );

    // 盛开的睡莲花朵
    if (pad.hasFlower) {
      final fr = r * 0.36;
      const petalCount = 8;
      final petalPaint = Paint();
      for (var layer = 0; layer < 2; layer++) {
        final layerRadius = layer == 0 ? fr : fr * 0.7;
        final angleOffset = layer == 0 ? 0.0 : math.pi / petalCount;
        for (var p = 0; p < petalCount; p++) {
          final angle = (p * math.pi * 2) / petalCount + angleOffset;
          canvas.save();
          canvas.translate(-r * 0.16, -r * 0.14);
          canvas.rotate(angle);
          if (pad.flowerColor == LotusFlowerColor.pink) {
            if (layer == 0) {
              petalPaint.color = timeMode == TimeMode.night
                  ? const Color.fromRGBO(216, 132, 168, 0.88)
                  : const Color.fromRGBO(251, 182, 206, 0.96);
            } else {
              petalPaint.color = timeMode == TimeMode.night
                  ? const Color.fromRGBO(244, 198, 218, 0.9)
                  : const Color.fromRGBO(255, 241, 242, 0.96);
            }
          } else {
            petalPaint.color = layer == 0
                ? (timeMode == TimeMode.night
                    ? const Color.fromRGBO(203, 213, 225, 0.86)
                    : const Color.fromRGBO(254, 243, 199, 0.96))
                : const Color.fromRGBO(255, 251, 235, 0.98);
          }
          canvas.drawOval(
            Rect.fromCenter(
              center: Offset(layerRadius * 0.55, 0),
              width: layerRadius * 1.24,
              height: layerRadius * 0.5,
            ),
            petalPaint,
          );
          canvas.restore();
        }
      }
      // 金黄花蕊
      canvas.drawCircle(
        Offset(-r * 0.16, -r * 0.14),
        fr * 0.22,
        Paint()
          ..color = timeMode == TimeMode.night
              ? const Color(0xFFFDE047)
              : const Color(0xFFF59E0B),
      );
    }

    canvas.restore();
  }

  /// 将静态湖底预渲染为离屏 ui.Image
  ui.Image bakeStaticBedImage(int width, int height) {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder);
    paintStaticPondBed(canvas, width.toDouble(), height.toDouble());
    final picture = recorder.endRecording();
    final image = picture.toImageSync(width, height);
    picture.dispose();
    return image;
  }

  /// 渲染单帧动态水下生态离屏 ui.Image（供着色器折射采样）
  ui.Image renderUnderwaterImage(
    int width,
    int height,
    double elapsedSec,
    ui.Image? staticBedImage,
  ) {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder);
    paintUnderwaterDynamic(
      canvas,
      width.toDouble(),
      height.toDouble(),
      elapsedSec,
      staticBedImage: staticBedImage,
    );
    final picture = recorder.endRecording();
    final image = picture.toImageSync(width, height);
    picture.dispose();
    return image;
  }
}
