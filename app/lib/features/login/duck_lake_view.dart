import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import '../../core/theme/app_theme.dart';
import 'pond_themes.dart';
import 'realistic_duck.dart';
import 'underwater_scene.dart';

/// 全屏湖面小黄鸭动画组件（1:1 复刻网页端 WebGL 物理着色器 + 水下生态 + 荷叶睡莲 + 写实小黄鸭）
/// - 底层：FragmentShader 实时物理湖面折射与焦散（加载失败自动降级 Canvas 2D）
/// - 顶层：漂浮荷叶睡莲（带点击推开回弹）+ 昼夜微粒/萤火虫
/// - 主角：写实小黄鸭 + 动态水波纹倒影 + 自主游动物理与 V 形尾流涟漪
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
    with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  static const double _duckSize = 116.0;

  late final Ticker _ticker;
  double _elapsedSec = 0.0;
  Duration? _lastTick;
  int _frameCount = 0;
  bool _isPaused = false;

  // 着色器与离屏水下纹理
  ui.FragmentShader? _shader;
  bool _shaderReady = false;
  ui.Image? _staticBedImage;
  ui.Image? _underwaterImage;
  int _uwWidth = 0;
  int _uwHeight = 0;

  // 昼夜主题平滑插值参数
  late final MutableWaterUniforms _curUniforms;

  // 水下与水面生态场景
  final UnderwaterScene _scene = UnderwaterScene.create();

  // 点击波纹与小黄鸭尾流涟漪池
  final List<RipplePoint> _ripples = [];
  final List<DuckWakePoint> _duckWakes = [];
  Offset? _lastWakePos;

  // 小黄鸭自主游动物理状态
  DuckPhysicsState _duck = DuckPhysicsState(x: 200, y: 360);
  Size _viewportSize = Size.zero;
  bool _initialized = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _curUniforms = MutableWaterUniforms.from(WaterThemeConfig.of(widget.timeMode));
    _loadShader();
    _ticker = createTicker(_onTick)..start();
  }

  /// 异步加载并编译 FragmentShader（失败则自动走 2D 降级绘制）
  Future<void> _loadShader() async {
    try {
      final program = await ui.FragmentProgram.fromAsset('shaders/water.frag');
      if (!mounted) return;
      _shader = program.fragmentShader();
      _shaderReady = true;
    } catch (_) {
      _shaderReady = false;
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final shouldPause = state != AppLifecycleState.resumed;
    if (shouldPause == _isPaused) return;
    _isPaused = shouldPause;
    if (_isPaused) {
      _lastTick = null;
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _ticker.dispose();
    _staticBedImage?.dispose();
    _underwaterImage?.dispose();
    _shader?.dispose();
    super.dispose();
  }

  /// 确保离屏水下静态缓存与当前视口匹配
  void _ensureUnderwaterBuffers(Size size) {
    final w = size.width;
    final h = size.height;
    if (w <= 0 || h <= 0) return;

    // 移动端限制离屏水下纹理宽度 <= 560px，经折射与焦散柔化后清晰度无损且帧率极高
    final uwScale = math.min(1.0, 560.0 / math.max(w, 1.0));
    final nextW = math.max(240, (w * uwScale).floor());
    final nextH = math.max(180, (h * uwScale).floor());

    if (_uwWidth != nextW || _uwHeight != nextH || _staticBedImage == null) {
      _uwWidth = nextW;
      _uwHeight = nextH;
      _staticBedImage?.dispose();
      _underwaterImage?.dispose();
      _staticBedImage = _scene.bakeStaticBedImage(_uwWidth, _uwHeight);
      _underwaterImage = _scene.renderUnderwaterImage(
        _uwWidth,
        _uwHeight,
        _elapsedSec,
        _staticBedImage,
      );
    }
  }

  /// 向湖面注入一条物理扩散波纹，并惊扰附近金鱼与荷叶
  void _spawnRipple(Offset pos, {double strength = 1.0}) {
    final w = math.max(_viewportSize.width, 1.0);
    final h = math.max(_viewportSize.height, 1.0);
    final u = pos.dx / w;
    final v = 1.0 - pos.dy / h;

    _ripples.add(
      RipplePoint(
        u: u,
        v: v,
        startTime: _elapsedSec,
        strength: strength,
      ),
    );
    if (_ripples.length > kMaxRipples) {
      _ripples.removeAt(0);
    }

    _scene.disturbAt(pos.dx / w, pos.dy / h, strength: strength);
  }

  void _onTick(Duration elapsed) {
    if (_isPaused) return;
    if (_lastTick == null) {
      _lastTick = elapsed;
      return;
    }

    final dt = ((elapsed - _lastTick!).inMicroseconds / 1e6).clamp(0.0, 0.05);
    _lastTick = elapsed;
    _elapsedSec += dt;
    _frameCount += 1;

    if (!_initialized || _viewportSize.width <= 0 || _viewportSize.height <= 0) {
      return;
    }

    final width = _viewportSize.width;
    final height = _viewportSize.height;

    // 1. 昼夜光影参数平滑插值（blend = 1 - exp(-dt * 3.1)）
    final blend = 1.0 - math.exp(-dt * 3.1);
    _curUniforms.blendToward(WaterThemeConfig.of(widget.timeMode), blend);

    // 2. 更新离屏水下生态画布（登录弹窗展开时降频至约 30fps，节省后台 GPU/CPU）
    final shouldUpdateUnderwater =
        _underwaterImage == null || !widget.isExpanded || _frameCount % 2 == 0;
    if (shouldUpdateUnderwater) {
      _scene.step(
        _elapsedSec,
        widget.isExpanded ? dt * 2.0 : dt,
        width,
        height,
      );
      _ensureUnderwaterBuffers(_viewportSize);
      if (_uwWidth > 0 && _uwHeight > 0) {
        final nextImg = _scene.renderUnderwaterImage(
          _uwWidth,
          _uwHeight,
          _elapsedSec,
          _staticBedImage,
        );
        final oldImg = _underwaterImage;
        _underwaterImage = nextImg;
        oldImg?.dispose();
      }
    } else {
      // 仅更新荷叶回弹与粒子漂移，保持顶层轻量流畅
      _scene.step(_elapsedSec, dt * 0.5, width, height);
    }

    // 3. 清理过期点击波纹与尾流涟漪
    _ripples.removeWhere((r) => _elapsedSec - r.startTime > kRippleLifetime);
    _duckWakes
        .removeWhere((wk) => _elapsedSec - wk.startTime > kDuckWakeLifetime);

    // 4. 更新小黄鸭自主游动物理（对齐 60fps 基准步长，保证 90Hz/120Hz 屏幕速度一致）
    if (!widget.isExpanded) {
      final stepScale = dt * 60.0;
      final margin = math.min(104.0, math.min(width, height) * 0.24);
      final clampEdge = math.min(64.0, math.min(width, height) * 0.16);
      final prevAngle = _duck.angle;
      final speed = 0.7 + _duck.curiosity * 0.25;
      _duck.curiosity = math.max(0.0, _duck.curiosity - dt * 0.8);

      _duck.angle +=
          (math.sin(_elapsedSec * 0.62) * 0.011 +
              math.cos(_elapsedSec * 0.31) * 0.008) *
          stepScale;

      var steerX = math.cos(_duck.angle);
      var steerY = math.sin(_duck.angle);
      final steerPull = 0.09 * stepScale;
      if (_duck.x < margin) steerX += steerPull;
      if (_duck.x > width - margin) steerX -= steerPull;
      if (_duck.y < margin) steerY += steerPull;
      if (_duck.y > height - margin) steerY -= steerPull;

      _duck.angle = math.atan2(steerY, steerX);
      var turnDelta = _duck.angle - prevAngle;
      while (turnDelta > math.pi) {
        turnDelta -= math.pi * 2;
      }
      while (turnDelta < -math.pi) {
        turnDelta += math.pi * 2;
      }
      final targetBank = (turnDelta * 45.0).clamp(-4.5, 4.5);
      _duck.bankAngle = lerpDoubleVal(
        _duck.bankAngle,
        targetBank,
        (0.08 * stepScale).clamp(0.0, 1.0),
      );

      _duck.vx = math.cos(_duck.angle) * speed;
      _duck.vy = math.sin(_duck.angle) * speed;

      _duck.x = (_duck.x + _duck.vx * stepScale)
          .clamp(clampEdge, math.max(clampEdge, width - clampEdge));
      _duck.y = (_duck.y + _duck.vy * stepScale)
          .clamp(clampEdge, math.max(clampEdge, height - clampEdge));

      if (_duck.vx > 0.06) {
        _duck.facingRight = true;
      } else if (_duck.vx < -0.06) {
        _duck.facingRight = false;
      }

      // 按移动距离在小黄鸭身后连续生成精致小尾流涟漪
      final wakeX = _duck.x - math.cos(_duck.angle) * 18.0;
      final wakeY = _duck.y + 27.0 - math.sin(_duck.angle) * 6.0;
      final prevWake = _lastWakePos;
      final distFromLast = prevWake == null
          ? double.infinity
          : (Offset(wakeX, wakeY) - prevWake).distance;

      if (distFromLast >= kDuckWakeStepPx ||
          _elapsedSec - _duck.lastWakeTime > 0.38) {
        _duck.lastWakeTime = _elapsedSec;
        _lastWakePos = Offset(wakeX, wakeY);
        final wakeStrength = 0.88 + math.min(0.2, _duck.curiosity * 0.2);
        _duckWakes.add(
          DuckWakePoint(
            u: wakeX / math.max(width, 1.0),
            v: 1.0 - wakeY / math.max(height, 1.0),
            startTime: _elapsedSec,
            strength: wakeStrength,
          ),
        );
        if (_duckWakes.length > kMaxDuckWakes) {
          _duckWakes.removeAt(0);
        }
      }
    }

    if (mounted) {
      setState(() {});
    }
  }

  void _handleTapDown(TapDownDetails details) {
    if (widget.isExpanded) return;
    final tapPos = details.localPosition;

    // 命中鸭子主体区域 → 产生涟漪并展开登录弹窗（对齐网页端 App.tsx）
    final duckCenter = Offset(_duck.x, _duck.y);
    if ((tapPos - duckCenter).distance <= 68.0) {
      _spawnRipple(Offset(_duck.x, _duck.y + 16.0), strength: 0.92);
      _duck.curiosity = 0.85;
      widget.onDuckTap();
      return;
    }

    // 点击湖面 → 注入物理扩散波纹并惊扰附近金鱼与荷叶
    _spawnRipple(tapPos, strength: 1.0);
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final nextSize = Size(constraints.maxWidth, constraints.maxHeight);
        final sizeChanged = nextSize != _viewportSize;
        _viewportSize = nextSize;

        if (!_initialized && nextSize.width > 0 && nextSize.height > 0) {
          _initialized = true;
          _duck = DuckPhysicsState(
            x: nextSize.width * 0.45,
            y: nextSize.height * 0.56,
          );
          _lastWakePos = null;
          _ensureUnderwaterBuffers(nextSize);
        } else if (sizeChanged && nextSize.width > 0 && nextSize.height > 0) {
          final clampEdge = math.min(84.0, math.min(nextSize.width, nextSize.height) * 0.2);
          _duck.x = _duck.x.clamp(clampEdge, math.max(clampEdge, nextSize.width - clampEdge));
          _duck.y = _duck.y.clamp(clampEdge, math.max(clampEdge, nextSize.height - clampEdge));
        }

        final bobY = math.sin(_elapsedSec * 2.7) * 3.4;
        final tiltRad =
            (math.sin(_elapsedSec * 2.0) * 2.4 + _duck.bankAngle) *
            math.pi /
            180.0;

        return GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTapDown: _handleTapDown,
          child: Stack(
            fit: StackFit.expand,
            children: [
              // 底层：WebGL 级实时物理湖面着色器（自动降级 Canvas 2D）
              RepaintBoundary(
                child: CustomPaint(
                  size: nextSize,
                  painter: _WaterShaderPainter(
                    shader: _shaderReady ? _shader : null,
                    underwaterImage: _underwaterImage,
                    uniforms: _curUniforms,
                    elapsedSec: _elapsedSec,
                    ripples: _ripples,
                    duckWakes: _duckWakes,
                  ),
                ),
              ),

              // 顶层：漂浮荷叶睡莲 + 昼夜微粒/萤火虫
              IgnorePointer(
                child: CustomPaint(
                  size: nextSize,
                  painter: _SurfaceOverlayPainter(
                    scene: _scene,
                    elapsedSec: _elapsedSec,
                    timeMode: widget.timeMode,
                  ),
                ),
              ),

              // 主角层：自主游动的写实小黄鸭 + 动态波纹水面倒影 + 极简提示气泡
              if (_initialized)
                Positioned(
                  left: _duck.x - _duckSize * 0.5,
                  top: _duck.y - _duckSize * 0.5,
                  width: _duckSize,
                  height: _duckSize,
                  child: IgnorePointer(
                    child: AnimatedOpacity(
                      duration: const Duration(milliseconds: 300),
                      opacity: widget.isExpanded ? 0.0 : 1.0,
                      child: AnimatedScale(
                        duration: const Duration(milliseconds: 300),
                        scale: widget.isExpanded ? 0.5 : 1.0,
                        child: Stack(
                          clipBehavior: Clip.none,
                          alignment: Alignment.center,
                          children: [
                            // 极简气泡提示（对齐 DuckSwimmer.tsx）
                            Positioned(
                              top: -34,
                              child: _DuckHintBubble(
                                timeMode: widget.timeMode,
                                elapsedSec: _elapsedSec,
                              ),
                            ),
                            // 随游动方向翻转、起伏与压弯倾角的小黄鸭主体及倒影
                            Transform(
                              alignment: Alignment.center,
                              transform: Matrix4.identity()
                                ..translateByDouble(0.0, bobY, 0.0, 1.0)
                                ..scaleByDouble(
                                  _duck.facingRight ? 1.0 : -1.0,
                                  1.0,
                                  1.0,
                                  1.0,
                                )
                                ..rotateZ(tiltRad),
                              child: SizedBox(
                                width: _duckSize,
                                height: _duckSize,
                                child: Stack(
                                  clipBehavior: Clip.none,
                                  children: [
                                    // 水面动态波纹倒影（位于吃水线下方，压扁 0.58）
                                    Positioned(
                                      left: 0,
                                      top: _duckSize * 0.77,
                                      width: _duckSize,
                                      height: _duckSize * 0.58,
                                      child: RepaintBoundary(
                                        child: CustomPaint(
                                          painter: DuckReflectionPainter(
                                            timeMode: widget.timeMode,
                                            elapsedSec: _elapsedSec,
                                          ),
                                        ),
                                      ),
                                    ),
                                    // 写实小黄鸭主体
                                    Positioned.fill(
                                      child: CustomPaint(
                                        painter: RealisticDuckPainter(
                                          timeMode: widget.timeMode,
                                          inWater: true,
                                          isReflection: false,
                                          elapsedSec: _elapsedSec,
                                        ),
                                      ),
                                    ),
                                  ],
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
        );
      },
    );
  }
}

/// 极简「点击登录」气泡（样式与呼吸指示灯对齐 frontend/src/components/duck/DuckSwimmer.tsx）
class _DuckHintBubble extends StatelessWidget {
  final TimeMode timeMode;
  final double elapsedSec;

  const _DuckHintBubble({
    required this.timeMode,
    required this.elapsedSec,
  });

  @override
  Widget build(BuildContext context) {
    final pulse = 0.5 + 0.5 * math.sin(elapsedSec * (math.pi * 2 / 2.4));
    final bgColor = switch (timeMode) {
      TimeMode.day => const Color.fromRGBO(255, 255, 255, 0.92),
      TimeMode.dusk => const Color.fromRGBO(76, 5, 25, 0.78),
      TimeMode.night => const Color.fromRGBO(15, 23, 42, 0.80),
    };
    final borderColor = switch (timeMode) {
      TimeMode.day => const Color.fromRGBO(255, 255, 255, 0.80),
      TimeMode.dusk => const Color.fromRGBO(253, 230, 138, 0.30),
      TimeMode.night => const Color.fromRGBO(148, 163, 184, 0.25),
    };
    final textColor = switch (timeMode) {
      TimeMode.day => const Color(0xFF0C4A6E),
      TimeMode.dusk => const Color(0xFFFFFBEB),
      TimeMode.night => const Color(0xFFF0F9FF),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 5.5),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: borderColor),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.16),
            blurRadius: 12,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Transform.scale(
            scale: 1.0 + pulse * 0.18,
            child: Container(
              width: 6,
              height: 6,
              decoration: BoxDecoration(
                color: const Color(0xFFFBBF24)
                    .withValues(alpha: 0.72 + pulse * 0.28),
                shape: BoxShape.circle,
              ),
            ),
          ),
          const SizedBox(width: 6),
          Text(
            '点击登录',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w500,
              color: textColor,
            ),
          ),
        ],
      ),
    );
  }
}

/// 底层湖面着色器绘制器（支持 FragmentShader 全特性 + Canvas 2D 优雅降级）
class _WaterShaderPainter extends CustomPainter {
  final ui.FragmentShader? shader;
  final ui.Image? underwaterImage;
  final MutableWaterUniforms uniforms;
  final double elapsedSec;
  final List<RipplePoint> ripples;
  final List<DuckWakePoint> duckWakes;

  _WaterShaderPainter({
    required this.shader,
    required this.underwaterImage,
    required this.uniforms,
    required this.elapsedSec,
    required this.ripples,
    required this.duckWakes,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final s = shader;
    final uw = underwaterImage;

    if (s != null && uw != null) {
      // 绑定水下生态离屏纹理（sampler slot 0）
      s.setImageSampler(0, uw);

      // 与 impellerc reflection JSON 严格一致的 float slot 布局：
      // 0..1: u_resolution, 2..3: u_viewportSize, 4: u_time
      s.setFloat(0, size.width);
      s.setFloat(1, size.height);
      s.setFloat(2, math.max(size.width, 1.0));
      s.setFloat(3, math.max(size.height, 1.0));
      s.setFloat(4, elapsedSec);

      // 5..25: 7 组 vec3 颜色与太阳方向
      s.setFloat(5, uniforms.deepColor[0]);
      s.setFloat(6, uniforms.deepColor[1]);
      s.setFloat(7, uniforms.deepColor[2]);

      s.setFloat(8, uniforms.shallowColor[0]);
      s.setFloat(9, uniforms.shallowColor[1]);
      s.setFloat(10, uniforms.shallowColor[2]);

      s.setFloat(11, uniforms.skyColor[0]);
      s.setFloat(12, uniforms.skyColor[1]);
      s.setFloat(13, uniforms.skyColor[2]);

      s.setFloat(14, uniforms.horizonColor[0]);
      s.setFloat(15, uniforms.horizonColor[1]);
      s.setFloat(16, uniforms.horizonColor[2]);

      s.setFloat(17, uniforms.sunColor[0]);
      s.setFloat(18, uniforms.sunColor[1]);
      s.setFloat(19, uniforms.sunColor[2]);

      s.setFloat(20, uniforms.sparkleColor[0]);
      s.setFloat(21, uniforms.sparkleColor[1]);
      s.setFloat(22, uniforms.sparkleColor[2]);

      s.setFloat(23, uniforms.sunDir[0]);
      s.setFloat(24, uniforms.sunDir[1]);
      s.setFloat(25, uniforms.sunDir[2]);

      // 26..29: 焦散/星光/碎光锐度/水下可见度
      s.setFloat(26, uniforms.causticsStrength);
      s.setFloat(27, uniforms.starStrength);
      s.setFloat(28, uniforms.glitterSharpness);
      s.setFloat(29, uniforms.underwaterVisibility);

      // 30..32: u_underwaterTint
      s.setFloat(30, uniforms.underwaterTint[0]);
      s.setFloat(31, uniforms.underwaterTint[1]);
      s.setFloat(32, uniforms.underwaterTint[2]);

      // 33..128: u_ripples[24] (每项 vec4: u, v, age, strength)
      var idx = 33;
      for (var i = 0; i < kMaxRipples; i++) {
        if (i < ripples.length) {
          final r = ripples[i];
          s.setFloat(idx++, r.u);
          s.setFloat(idx++, r.v);
          s.setFloat(idx++, elapsedSec - r.startTime);
          s.setFloat(idx++, r.strength);
        } else {
          s.setFloat(idx++, 0.0);
          s.setFloat(idx++, 0.0);
          s.setFloat(idx++, -1.0);
          s.setFloat(idx++, 0.0);
        }
      }

      // 129..192: u_duckWakes[16] (每项 vec4: u, v, age, strength)
      for (var i = 0; i < kMaxDuckWakes; i++) {
        if (i < duckWakes.length) {
          final wk = duckWakes[i];
          s.setFloat(idx++, wk.u);
          s.setFloat(idx++, wk.v);
          s.setFloat(idx++, elapsedSec - wk.startTime);
          s.setFloat(idx++, wk.strength);
        } else {
          s.setFloat(idx++, 0.0);
          s.setFloat(idx++, 0.0);
          s.setFloat(idx++, -1.0);
          s.setFloat(idx++, 0.0);
        }
      }

      canvas.drawRect(Offset.zero & size, Paint()..shader = s);
      return;
    }

    // 优雅降级：Canvas 2D（1:1 对齐 useLakeEngine.ts 降级分支）
    if (uw != null) {
      canvas.drawImageRect(
        uw,
        Rect.fromLTWH(0, 0, uw.width.toDouble(), uw.height.toDouble()),
        Offset.zero & size,
        Paint()..filterQuality = FilterQuality.low,
      );
    }

    Color toColor(List<double> c, double a) => Color.fromRGBO(
          (c[0] * 255).round().clamp(0, 255),
          (c[1] * 255).round().clamp(0, 255),
          (c[2] * 255).round().clamp(0, 255),
          a,
        );

    final gradPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          toColor(uniforms.horizonColor, 0.72),
          toColor(uniforms.shallowColor, 0.42),
          toColor(uniforms.deepColor, 0.35),
        ],
        stops: const [0.0, 0.45, 1.0],
      ).createShader(Offset.zero & size);
    canvas.drawRect(Offset.zero & size, gradPaint);

    // 点击波纹
    for (final r in ripples) {
      final age = elapsedSec - r.startTime;
      final radius = age * 95.0;
      final alpha = ((1.0 - age / 4.8) * 0.55 * r.strength).clamp(0.0, 1.0);
      if (alpha <= 0.004) continue;
      canvas.drawOval(
        Rect.fromCenter(
          center: Offset(r.u * size.width, (1.0 - r.v) * size.height),
          width: radius * 2.0,
          height: radius * 1.44,
        ),
        Paint()
          ..color = Colors.white.withValues(alpha: alpha)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.6,
      );
    }

    // 小黄鸭尾流涟漪
    for (final wk in duckWakes) {
      final age = elapsedSec - wk.startTime;
      final rx = 5.5 + age * 10.5;
      final ry = rx / 2.2;
      final fadeIn = (age / 0.2).clamp(0.0, 1.0);
      final fadeOut =
          math.exp(-age * 0.72) * (1.0 - (math.max(0.0, age - 2.6) / 1.0)).clamp(0.0, 1.0);
      final alpha = (fadeIn * fadeOut * 0.45 * wk.strength).clamp(0.0, 1.0);
      if (alpha <= 0.005) continue;
      canvas.drawOval(
        Rect.fromCenter(
          center: Offset(wk.u * size.width, (1.0 - wk.v) * size.height),
          width: rx * 2.0,
          height: ry * 2.0,
        ),
        Paint()
          ..color = Colors.white.withValues(alpha: alpha)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.1,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _WaterShaderPainter oldDelegate) => true;
}

/// 顶层荷叶睡莲与昼夜氛围微粒绘制器
class _SurfaceOverlayPainter extends CustomPainter {
  final UnderwaterScene scene;
  final double elapsedSec;
  final TimeMode timeMode;

  _SurfaceOverlayPainter({
    required this.scene,
    required this.elapsedSec,
    required this.timeMode,
  });

  @override
  void paint(Canvas canvas, Size size) {
    scene.paintSurfaceOverlay(
      canvas,
      size.width,
      size.height,
      elapsedSec,
      timeMode,
    );
  }

  @override
  bool shouldRepaint(covariant _SurfaceOverlayPainter oldDelegate) => true;
}
