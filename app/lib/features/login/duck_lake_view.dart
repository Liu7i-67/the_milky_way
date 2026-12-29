import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import '../../core/theme/app_theme.dart';

/// 小黄鸭昼夜三档光照配色（严格对齐 frontend/src/constants/duckLighting.ts）
class _DuckLight {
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

  const _DuckLight({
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
  });

  static _DuckLight of(TimeMode mode) {
    switch (mode) {
      case TimeMode.day:
        return const _DuckLight(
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
        );
      case TimeMode.dusk:
        return const _DuckLight(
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
        );
      case TimeMode.night:
        return const _DuckLight(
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
        );
    }
  }
}

/// 单枚涟漪数据（点击扩散波纹 / 游动尾流小涟漪）
class _Ripple {
  final Offset pos;
  final double birthTime;
  final double maxRadius;
  final double lifetime;
  final bool isWake;

  const _Ripple({
    required this.pos,
    required this.birthTime,
    required this.maxRadius,
    required this.lifetime,
    required this.isWake,
  });
}

/// 湖面游动小黄鸭动画组件（含点击水波纹、尾流涟漪、水面倒影、自然眨眼与昼夜光影）
class DuckLakeCanvas extends StatefulWidget {
  final TimeMode timeMode;
  final bool isExpanded;
  final VoidCallback onDuckTap;

  const DuckLakeCanvas({
    super.key,
    required this.timeMode,
    required this.isExpanded,
    required this.onDuckTap,
  });

  @override
  State<DuckLakeCanvas> createState() => _DuckLakeCanvasState();
}

class _DuckLakeCanvasState extends State<DuckLakeCanvas>
    with SingleTickerProviderStateMixin {
  late final Ticker _ticker;
  double _elapsed = 0;
  Duration? _lastTick;

  // 小黄鸭物理游动状态
  Offset _pos = Offset.zero;
  Offset _vel = const Offset(36, 12);
  Offset? _target;
  bool _facingRight = true;
  double _bankAngle = 0;
  double _lastWakeTime = 0;
  Offset _lastWakePos = Offset.zero;
  bool _initialized = false;

  // 涟漪与氛围微粒
  final List<_Ripple> _ripples = [];
  final List<Offset> _ambientSeeds = List.generate(
    18,
    (i) => Offset(
      ((i * 73) % 100) / 100.0,
      ((i * 41 + 17) % 100) / 100.0,
    ),
  );

  Size _size = Size.zero;

  @override
  void initState() {
    super.initState();
    _ticker = createTicker(_onTick)..start();
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  void _onTick(Duration elapsed) {
    if (_lastTick == null) {
      _lastTick = elapsed;
      return;
    }
    final dt = ((elapsed - _lastTick!).inMicroseconds / 1e6).clamp(0.0, 0.05);
    _lastTick = elapsed;
    _elapsed += dt;

    if (!_initialized || _size.width <= 0 || _size.height <= 0) {
      return;
    }

    // 自主巡游或游向用户点击的湖面位置
    const padX = 76.0;
    const padY = 120.0;
    final minX = math.min(padX, _size.width * 0.25);
    final maxX = math.max(_size.width - padX, _size.width * 0.75);
    final minY = math.min(padY, _size.height * 0.28);
    final maxY = math.max(_size.height - padY, _size.height * 0.74);

    if (_target == null) {
      // 柔和的 8 字形巡游目标点
      final cx = _size.width * 0.5;
      final cy = _size.height * 0.48;
      final rx = (_size.width * 0.28).clamp(40.0, 180.0);
      final ry = (_size.height * 0.14).clamp(32.0, 110.0);
      final t = _elapsed * 0.36;
      final goal = Offset(
        cx + math.sin(t) * rx,
        cy + math.sin(t * 2) * ry * 0.65,
      );
      _steerToward(goal, dt, speed: 46);
    } else {
      final dist = (_target! - _pos).distance;
      if (dist < 26) {
        _target = null;
      } else {
        _steerToward(_target!, dt, speed: 88);
      }
    }

    _pos = Offset(
      (_pos.dx + _vel.dx * dt).clamp(minX, maxX),
      (_pos.dy + _vel.dy * dt).clamp(minY, maxY),
    );

    if (_vel.dx.abs() > 3.5) {
      _facingRight = _vel.dx > 0;
    }

    final targetBank = (_vel.dy / 110.0).clamp(-0.14, 0.14) *
        (_facingRight ? 1.0 : -1.0);
    _bankAngle += (targetBank - _bankAngle) * math.min(1.0, dt * 6.0);

    // 定期生成尾流小涟漪
    if (!widget.isExpanded &&
        (_pos - _lastWakePos).distance > 18 &&
        _elapsed - _lastWakeTime > 0.28) {
      _lastWakeTime = _elapsed;
      _lastWakePos = _pos;
      _ripples.add(
        _Ripple(
          pos: Offset(_pos.dx, _pos.dy + 22),
          birthTime: _elapsed,
          maxRadius: 34,
          lifetime: 2.8,
          isWake: true,
        ),
      );
      if (_ripples.length > 32) {
        _ripples.removeAt(0);
      }
    }

    // 清理过期涟漪
    _ripples.removeWhere((r) => _elapsed - r.birthTime > r.lifetime);

    if (mounted) {
      setState(() {});
    }
  }

  void _steerToward(Offset goal, double dt, {required double speed}) {
    final diff = goal - _pos;
    final dist = diff.distance;
    if (dist < 1) return;
    final desired = (diff / dist) * speed;
    _vel = Offset(
      _vel.dx + (desired.dx - _vel.dx) * math.min(1.0, dt * 2.2),
      _vel.dy + (desired.dy - _vel.dy) * math.min(1.0, dt * 2.2),
    );
  }

  void _handleTapDown(TapDownDetails details) {
    if (widget.isExpanded) return;
    final tapPos = details.localPosition;

    // 点击命中鸭子主体区域 → 打开登录框
    final duckCenter = _pos;
    if ((tapPos - duckCenter).distance < 70) {
      widget.onDuckTap();
      return;
    }

    // 点击湖面其他区域 → 产生扩散水波纹并吸引小黄鸭游过去
    _target = tapPos;
    _ripples.add(
      _Ripple(
        pos: tapPos,
        birthTime: _elapsed,
        maxRadius: 96,
        lifetime: 2.0,
        isWake: false,
      ),
    );
    if (_ripples.length > 32) {
      _ripples.removeAt(0);
    }
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        _size = Size(constraints.maxWidth, constraints.maxHeight);
        if (!_initialized && _size.width > 0 && _size.height > 0) {
          _initialized = true;
          _pos = Offset(_size.width * 0.5, _size.height * 0.48);
          _lastWakePos = _pos;
        }

        final light = _DuckLight.of(widget.timeMode);
        final bobY = math.sin(_elapsed * 2.8) * 4.5;
        final blinkCycle = _elapsed % 4.6;
        final isBlinking = blinkCycle > 4.44;

        return GestureDetector(
          behavior: HitTestBehavior.translucent,
          onTapDown: _handleTapDown,
          child: CustomPaint(
            size: _size,
            painter: _LakeBackdropPainter(
              timeMode: widget.timeMode,
              elapsed: _elapsed,
              ripples: _ripples,
              ambientSeeds: _ambientSeeds,
            ),
            child: Stack(
              children: [
                if (_initialized)
                  Positioned(
                    left: _pos.dx - 64,
                    top: _pos.dy - 60 + bobY,
                    child: IgnorePointer(
                      child: AnimatedOpacity(
                        duration: const Duration(milliseconds: 320),
                        opacity: widget.isExpanded ? 0.0 : 1.0,
                        child: AnimatedScale(
                          duration: const Duration(milliseconds: 320),
                          scale: widget.isExpanded ? 0.65 : 1.0,
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              // 悬浮气泡提示「点击登录」
                              Container(
                                margin: const EdgeInsets.only(bottom: 2),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 5,
                                ),
                                decoration: BoxDecoration(
                                  color: widget.timeMode == TimeMode.day
                                      ? Colors.white.withValues(alpha: 0.92)
                                      : widget.timeMode == TimeMode.dusk
                                          ? const Color(0xC74C0519)
                                          : const Color(0xCC0F172A),
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(
                                    color: Colors.white.withValues(alpha: 0.45),
                                  ),
                                  boxShadow: [
                                    BoxShadow(
                                      color: Colors.black.withValues(alpha: 0.14),
                                      blurRadius: 10,
                                      offset: const Offset(0, 4),
                                    ),
                                  ],
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Container(
                                      width: 6,
                                      height: 6,
                                      decoration: const BoxDecoration(
                                        color: Color(0xFFF59E0B),
                                        shape: BoxShape.circle,
                                      ),
                                    ),
                                    const SizedBox(width: 6),
                                    Text(
                                      '点击登录',
                                      style: TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w600,
                                        color: widget.timeMode == TimeMode.day
                                            ? const Color(0xFF0C4A6E)
                                            : Colors.white,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              // 小黄鸭主体 + 倒影
                              Transform(
                                alignment: Alignment.center,
                                transform: Matrix4.identity()
                                  ..rotateZ(_bankAngle)
                                  ..scaleByDouble(
                                    _facingRight ? 1.0 : -1.0,
                                    1.0,
                                    1.0,
                                    1.0,
                                  ),
                                child: SizedBox(
                                  width: 128,
                                  height: 146,
                                  child: CustomPaint(
                                    painter: _DuckPainter(
                                      light: light,
                                      isBlinking: isBlinking,
                                      elapsed: _elapsed,
                                      timeMode: widget.timeMode,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        );
      },
    );
  }
}

/// 湖面波光、星点/萤火虫微粒与水波涟漪绘制器
class _LakeBackdropPainter extends CustomPainter {
  final TimeMode timeMode;
  final double elapsed;
  final List<_Ripple> ripples;
  final List<Offset> ambientSeeds;

  _LakeBackdropPainter({
    required this.timeMode,
    required this.elapsed,
    required this.ripples,
    required this.ambientSeeds,
  });

  @override
  void paint(Canvas canvas, Size size) {
    // 1. 柔和的水面光纹条带
    final shimmerColor = timeMode == TimeMode.day
        ? Colors.white.withValues(alpha: 0.14)
        : timeMode == TimeMode.dusk
            ? const Color(0xFFFDE68A).withValues(alpha: 0.12)
            : const Color(0xFFBAE6FD).withValues(alpha: 0.10);
    final wavePaint = Paint()
      ..color = shimmerColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.6
      ..strokeCap = StrokeCap.round;

    for (var i = 0; i < 9; i++) {
      final y = size.height * (0.16 + i * 0.085);
      final shift = math.sin(elapsed * 0.8 + i * 1.1) * 18;
      final path = Path()
        ..moveTo(size.width * 0.12 + shift, y)
        ..quadraticBezierTo(
          size.width * 0.5 + shift * 0.5,
          y + math.sin(elapsed * 1.2 + i) * 6,
          size.width * 0.88 + shift,
          y,
        );
      canvas.drawPath(path, wavePaint);
    }

    // 2. 氛围粒子（日间花絮 / 黄昏暖尘 / 夜间萤火虫）
    final particleBase = timeMode == TimeMode.day
        ? const Color(0xFFFFFBEB)
        : timeMode == TimeMode.dusk
            ? const Color(0xFFFED7AA)
            : const Color(0xFFD9F99D);
    for (var i = 0; i < ambientSeeds.length; i++) {
      final seed = ambientSeeds[i];
      final px = (seed.dx * size.width + math.sin(elapsed * 0.4 + i) * 14) %
          size.width;
      final py = (seed.dy * size.height + math.cos(elapsed * 0.35 + i) * 10) %
          size.height;
      final twinkle = 0.25 + 0.75 * (0.5 + 0.5 * math.sin(elapsed * 1.9 + i * 2));
      final r = (i % 3 == 0 ? 2.6 : 1.7) * (0.85 + twinkle * 0.25);
      canvas.drawCircle(
        Offset(px, py),
        r,
        Paint()
          ..color = particleBase.withValues(
            alpha: (timeMode == TimeMode.day ? 0.38 : 0.65) * twinkle,
          ),
      );
    }

    // 3. 涟漪扩散（尾流涟漪 + 点击扩散波纹）
    for (final ripple in ripples) {
      final progress = ((elapsed - ripple.birthTime) / ripple.lifetime)
          .clamp(0.0, 1.0);
      final radius = ripple.maxRadius * Curves.easeOut.transform(progress);
      final alpha = (1.0 - progress) * (ripple.isWake ? 0.38 : 0.58);
      final color = timeMode == TimeMode.dusk
          ? const Color(0xFFFDE68A).withValues(alpha: alpha)
          : Colors.white.withValues(alpha: alpha);
      final paint = Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = ripple.isWake ? 1.4 : 2.1;

      canvas.drawOval(
        Rect.fromCenter(
          center: ripple.pos,
          width: radius * 2.15,
          height: radius * 0.72,
        ),
        paint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _LakeBackdropPainter oldDelegate) => true;
}

/// 写实可爱小黄鸭绘制器（含身体、胸腹、尾巴、翅膀、头部、橘喙、眨眼眼眸、吃水线与水面倒影）
class _DuckPainter extends CustomPainter {
  final _DuckLight light;
  final bool isBlinking;
  final double elapsed;
  final TimeMode timeMode;

  _DuckPainter({
    required this.light,
    required this.isBlinking,
    required this.elapsed,
    required this.timeMode,
  });

  @override
  void paint(Canvas canvas, Size size) {
    // 1. 水面吃水线接触阴影与弯月高光
    canvas.drawOval(
      Rect.fromCenter(
        center: const Offset(64, 93),
        width: 82,
        height: 14,
      ),
      Paint()
        ..color = light.aoColor.withValues(
          alpha: timeMode == TimeMode.night ? 0.52 : 0.30,
        ),
    );

    // 2. 水面倒影（垂直翻转 + 半透明）
    canvas.save();
    canvas.translate(0, 152);
    canvas.scale(1, -0.52);
    canvas.saveLayer(
      const Rect.fromLTWH(0, 0, 128, 120),
      Paint()..color = Colors.white.withValues(alpha: 0.28),
    );
    _drawDuckBody(canvas, drawEye: false);
    canvas.restore();
    canvas.restore();

    // 3. 小黄鸭主体
    _drawDuckBody(canvas, drawEye: true);

    // 4. 前方弯月形吃水线水膜高光
    final meniscusPaint = Paint()
      ..color = light.meniscusColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.8
      ..strokeCap = StrokeCap.round;
    final meniscus = Path()
      ..moveTo(22, 92)
      ..quadraticBezierTo(64, 100, 105, 90);
    canvas.drawPath(meniscus, meniscusPaint);
  }

  void _drawDuckBody(Canvas canvas, {required bool drawEye}) {
    final bodyGrad = RadialGradient(
      center: const Alignment(-0.1, -0.35),
      radius: 0.9,
      colors: [light.crownHighlight, light.bodyMid, light.bodyShadow],
      stops: const [0.0, 0.45, 1.0],
    );

    // 身体（含上翘小尾巴）
    final bodyPath = Path()
      ..moveTo(22, 68)
      ..quadraticBezierTo(18, 54, 28, 56) // 翘尾
      ..quadraticBezierTo(38, 60, 50, 58)
      ..quadraticBezierTo(82, 54, 96, 72)
      ..quadraticBezierTo(100, 88, 84, 92)
      ..quadraticBezierTo(52, 97, 28, 90)
      ..quadraticBezierTo(18, 82, 22, 68)
      ..close();
    canvas.drawPath(
      bodyPath,
      Paint()..shader = bodyGrad.createShader(const Rect.fromLTWH(16, 48, 88, 50)),
    );

    // 翅膀层次与柔光描边
    final wingPath = Path()
      ..moveTo(39, 68)
      ..quadraticBezierTo(62, 58, 79, 72)
      ..quadraticBezierTo(70, 86, 46, 84)
      ..quadraticBezierTo(34, 80, 39, 68)
      ..close();
    canvas.drawPath(
      wingPath,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            light.crownHighlight.withValues(alpha: 0.92),
            light.bodyMid,
            light.bodyShadow,
          ],
        ).createShader(const Rect.fromLTWH(34, 60, 48, 28)),
    );
    canvas.drawPath(
      wingPath,
      Paint()
        ..color = light.rimLight.withValues(alpha: 0.45)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.2,
    );

    // 头部圆球
    final headRect = Rect.fromCenter(
      center: const Offset(78, 46),
      width: 48,
      height: 44,
    );
    canvas.drawOval(
      headRect,
      Paint()
        ..shader = RadialGradient(
          center: const Alignment(-0.22, -0.35),
          radius: 0.85,
          colors: [light.crownHighlight, light.bodyMid, light.bodyShadow],
          stops: const [0.0, 0.48, 1.0],
        ).createShader(headRect),
    );

    // 鸭喙（橘色渐变）
    final billPath = Path()
      ..moveTo(97, 45)
      ..quadraticBezierTo(116, 46, 114, 54)
      ..quadraticBezierTo(106, 59, 95, 55)
      ..close();
    canvas.drawPath(
      billPath,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [light.billTop, light.billMid, light.billDark],
        ).createShader(const Rect.fromLTWH(94, 44, 22, 16)),
    );

    // 眼眸（带自然眨眼与高光点）
    if (drawEye) {
      if (isBlinking) {
        canvas.drawLine(
          const Offset(83, 42),
          const Offset(91, 42),
          Paint()
            ..color = const Color(0xFF0F172A)
            ..strokeWidth = 2.2
            ..strokeCap = StrokeCap.round,
        );
      } else {
        canvas.drawCircle(
          const Offset(87, 42),
          4.2,
          Paint()..color = const Color(0xFF0F172A),
        );
        canvas.drawCircle(
          const Offset(88.5, 40.5),
          1.4,
          Paint()..color = light.eyeReflect,
        );
      }
      // 柔和腮红
      canvas.drawOval(
        Rect.fromCenter(center: const Offset(82, 50), width: 9, height: 5),
        Paint()..color = const Color(0xFFFB7185).withValues(alpha: 0.30),
      );
    }
  }

  @override
  bool shouldRepaint(covariant _DuckPainter oldDelegate) =>
      oldDelegate.isBlinking != isBlinking ||
      oldDelegate.timeMode != timeMode ||
      oldDelegate.elapsed != elapsed;
}
