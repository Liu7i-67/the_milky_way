import 'dart:io';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:the_milky_way/core/theme/app_theme.dart';
import 'package:the_milky_way/features/login/pond_themes.dart';
import 'package:the_milky_way/features/login/realistic_duck.dart';
import 'package:the_milky_way/features/login/underwater_scene.dart';

void main() {
  test('验证 water.frag 着色器加载、全部 uniform 绑定并渲染昼夜预览图', () async {
    TestWidgetsFlutterBinding.ensureInitialized();
    final program = await ui.FragmentProgram.fromAsset('shaders/water.frag');
    final shader = program.fragmentShader();

    const width = 390;
    const height = 844;
    final scene = UnderwaterScene.create();
    final bed = scene.bakeStaticBedImage(width, height);
    final uw = scene.renderUnderwaterImage(width, height, 2.2, bed);

    final outDir = Directory.systemTemp.path;

    for (final mode in TimeMode.values) {
      shader.setImageSampler(0, uw);
      final u = MutableWaterUniforms.from(WaterThemeConfig.of(mode));
      shader.setFloat(0, width.toDouble());
      shader.setFloat(1, height.toDouble());
      shader.setFloat(2, width.toDouble());
      shader.setFloat(3, height.toDouble());
      shader.setFloat(4, 2.2);

      var idx = 5;
      for (final v in [
        u.deepColor,
        u.shallowColor,
        u.skyColor,
        u.horizonColor,
        u.sunColor,
        u.sparkleColor,
        u.sunDir,
      ]) {
        shader.setFloat(idx++, v[0]);
        shader.setFloat(idx++, v[1]);
        shader.setFloat(idx++, v[2]);
      }
      shader.setFloat(idx++, u.causticsStrength);
      shader.setFloat(idx++, u.starStrength);
      shader.setFloat(idx++, u.glitterSharpness);
      shader.setFloat(idx++, u.underwaterVisibility);
      shader.setFloat(idx++, u.underwaterTint[0]);
      shader.setFloat(idx++, u.underwaterTint[1]);
      shader.setFloat(idx++, u.underwaterTint[2]);

      // 注入 1 个点击波纹演示效果
      shader.setFloat(idx++, 0.65);
      shader.setFloat(idx++, 0.36);
      shader.setFloat(idx++, 1.2);
      shader.setFloat(idx++, 1.0);
      for (var i = 1; i < kMaxRipples; i++) {
        shader.setFloat(idx++, 0.0);
        shader.setFloat(idx++, 0.0);
        shader.setFloat(idx++, -1.0);
        shader.setFloat(idx++, 0.0);
      }
      // 注入 3 条小黄鸭尾流涟漪演示效果
      const wakes = [
        (0.42, 0.41, 0.3, 0.9),
        (0.38, 0.43, 0.9, 0.9),
        (0.34, 0.45, 1.5, 0.9),
      ];
      for (var i = 0; i < kMaxDuckWakes; i++) {
        if (i < wakes.length) {
          final wk = wakes[i];
          shader.setFloat(idx++, wk.$1);
          shader.setFloat(idx++, wk.$2);
          shader.setFloat(idx++, wk.$3);
          shader.setFloat(idx++, wk.$4);
        } else {
          shader.setFloat(idx++, 0.0);
          shader.setFloat(idx++, 0.0);
          shader.setFloat(idx++, -1.0);
          shader.setFloat(idx++, 0.0);
        }
      }
      expect(idx, 193);

      final recorder = ui.PictureRecorder();
      final canvas = Canvas(recorder);
      canvas.drawRect(
        Rect.fromLTWH(0, 0, width.toDouble(), height.toDouble()),
        Paint()..shader = shader,
      );
      scene.paintSurfaceOverlay(
        canvas,
        width.toDouble(),
        height.toDouble(),
        2.2,
        mode,
      );

      // 绘制小黄鸭与倒影
      const duckSize = 116.0;
      const duckX = width * 0.45;
      const duckY = height * 0.56;
      canvas.save();
      canvas.translate(duckX - duckSize * 0.5, duckY - duckSize * 0.5);
      canvas.save();
      canvas.translate(0, duckSize * 0.77);
      DuckReflectionPainter(timeMode: mode, elapsedSec: 2.2)
          .paint(canvas, const Size(duckSize, duckSize * 0.58));
      canvas.restore();
      RealisticDuckPainter(
        timeMode: mode,
        inWater: true,
        isReflection: false,
        elapsedSec: 2.2,
      ).paint(canvas, const Size(duckSize, duckSize));
      canvas.restore();

      final pic = recorder.endRecording();
      final img = pic.toImageSync(width, height);
      final bd = await img.toByteData(format: ui.ImageByteFormat.png);
      expect(bd, isNotNull);
      final bytes = bd!.buffer.asUint8List();
      expect(bytes.length, greaterThan(1000));
      File('$outDir/pond_${mode.name}.png').writeAsBytesSync(bytes);

      img.dispose();
      pic.dispose();
    }

    uw.dispose();
    bed.dispose();
    shader.dispose();
  });
}
