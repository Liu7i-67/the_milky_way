import 'dart:io';
import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:image/image.dart' as img;
import 'package:path_provider/path_provider.dart';
import '../../core/widgets/common_widgets.dart';

/// 图片编辑完成后的返回结果
class GalleryEditedImageResult {
  final String filePath;
  final String fileName;
  final int width;
  final int height;

  const GalleryEditedImageResult({
    required this.filePath,
    required this.fileName,
    required this.width,
    required this.height,
  });
}

/// 裁切比例预设
enum _AspectPreset {
  free('自由', null),
  square('1:1', 1.0),
  r4x3('4:3', 4 / 3),
  r16x9('16:9', 16 / 9),
  r3x4('3:4', 3 / 4);

  const _AspectPreset(this.label, this.ratio);
  final String label;
  final double? ratio;
}

/// 裁切框拖拽模式
enum _DragMode { move, nw, ne, sw, se }

/// 传递给后台 Isolate 的图像导出参数
class _ExportParams {
  final String sourcePath;
  final String outputPath;
  final bool preservePng;
  final int rotationTurns; // 0, 1, 2, 3（每次顺时针 90°）
  final bool flipH;
  final bool flipV;
  final double cropX;
  final double cropY;
  final double cropW;
  final double cropH;

  const _ExportParams({
    required this.sourcePath,
    required this.outputPath,
    required this.preservePng,
    required this.rotationTurns,
    required this.flipH,
    required this.flipV,
    required this.cropX,
    required this.cropY,
    required this.cropW,
    required this.cropH,
  });
}

class _ExportOutput {
  final int width;
  final int height;

  const _ExportOutput(this.width, this.height);
}

/// 在后台 Isolate 中执行解码、EXIF 方向修正、旋转、翻转、裁切与编码保存
Future<_ExportOutput> _processAndSaveImage(_ExportParams p) async {
  final bytes = await File(p.sourcePath).readAsBytes();
  final decoded = img.decodeImage(bytes);
  if (decoded == null) {
    throw Exception('无法解析该图片文件');
  }

  // 先修正 EXIF 方向，保证与 Flutter Image.file 渲染一致
  var working = img.bakeOrientation(decoded);

  // 旋转（每次顺时针 90°）
  final angle = (p.rotationTurns % 4) * 90;
  if (angle != 0) {
    working = img.copyRotate(working, angle: angle);
  }

  // 镜像翻转
  if (p.flipH && p.flipV) {
    working = img.flip(working, direction: img.FlipDirection.both);
  } else if (p.flipH) {
    working = img.flipHorizontal(working);
  } else if (p.flipV) {
    working = img.flipVertical(working);
  }

  // 归一化裁切框换算为像素坐标
  final totalW = working.width;
  final totalH = working.height;
  final left = (p.cropX * totalW).round().clamp(0, math.max(0, totalW - 1)).toInt();
  final top = (p.cropY * totalH).round().clamp(0, math.max(0, totalH - 1)).toInt();
  final width = (p.cropW * totalW).round().clamp(1, totalW - left).toInt();
  final height = (p.cropH * totalH).round().clamp(1, totalH - top).toInt();

  if (left > 0 || top > 0 || width < totalW || height < totalH) {
    working = img.copyCrop(
      working,
      x: left,
      y: top,
      width: width,
      height: height,
    );
  }

  final encoded = p.preservePng
      ? img.encodePng(working)
      : img.encodeJpg(working, quality: 92);
  await File(p.outputPath).writeAsBytes(encoded, flush: true);

  return _ExportOutput(working.width, working.height);
}

/// 上传前单图编辑页面（支持 90° 旋转、水平/垂直镜像翻转、自由与固定比例裁切）
class GalleryImageEditorScreen extends StatefulWidget {
  final String filePath;
  final String fileName;

  const GalleryImageEditorScreen({
    super.key,
    required this.filePath,
    required this.fileName,
  });

  @override
  State<GalleryImageEditorScreen> createState() =>
      _GalleryImageEditorScreenState();
}

class _GalleryImageEditorScreenState extends State<GalleryImageEditorScreen> {
  // 旋转与翻转状态
  int _rotationTurns = 0; // 0..3，顺时针 90° 步进
  bool _flipH = false;
  bool _flipV = false;

  // 归一化裁切框（0~1）
  Rect _crop = const Rect.fromLTWH(0, 0, 1, 1);
  _AspectPreset _aspectPreset = _AspectPreset.free;

  // 原图真实尺寸（用于精确比例与输出尺寸估算）
  int _naturalW = 0;
  int _naturalH = 0;
  bool _loadingMeta = true;
  bool _exporting = false;

  // 拖拽状态
  _DragMode? _dragMode;
  Offset _dragStartLocal = Offset.zero;
  Rect _dragStartCrop = Rect.zero;

  static const double _minCropFraction = 0.12;

  @override
  void initState() {
    super.initState();
    _loadNaturalSize();
  }

  Future<void> _loadNaturalSize() async {
    try {
      final bytes = await File(widget.filePath).readAsBytes();
      final codec = await ui.instantiateImageCodec(bytes);
      final frame = await codec.getNextFrame();
      final imgObj = frame.image;
      if (!mounted) {
        imgObj.dispose();
        codec.dispose();
        return;
      }
      setState(() {
        _naturalW = imgObj.width;
        _naturalH = imgObj.height;
        _loadingMeta = false;
      });
      imgObj.dispose();
      codec.dispose();
    } catch (_) {
      if (mounted) {
        setState(() => _loadingMeta = false);
      }
    }
  }

  /// 当前旋转后的逻辑图像宽高
  (double, double) get _transformedSize {
    if (_naturalW <= 0 || _naturalH <= 0) return (1, 1);
    final swap = _rotationTurns.isOdd;
    return swap
        ? (_naturalH.toDouble(), _naturalW.toDouble())
        : (_naturalW.toDouble(), _naturalH.toDouble());
  }

  /// 预计输出像素宽高
  (int, int) get _outputPixelSize {
    final (tw, th) = _transformedSize;
    if (_naturalW <= 0 || _naturalH <= 0) return (0, 0);
    return (
      math.max(1, (tw * _crop.width).round()),
      math.max(1, (th * _crop.height).round()),
    );
  }

  void _rotateBy(int deltaTurns) {
    setState(() {
      _rotationTurns = (_rotationTurns + deltaTurns) % 4;
      if (_rotationTurns < 0) _rotationTurns += 4;
      _applyAspectPreset(_aspectPreset);
    });
  }

  void _resetAll() {
    setState(() {
      _rotationTurns = 0;
      _flipH = false;
      _flipV = false;
      _aspectPreset = _AspectPreset.free;
      _crop = const Rect.fromLTWH(0, 0, 1, 1);
    });
  }

  void _applyAspectPreset(_AspectPreset preset) {
    _aspectPreset = preset;
    final ratio = preset.ratio;
    if (ratio == null || _naturalW <= 0 || _naturalH <= 0) {
      _crop = const Rect.fromLTWH(0, 0, 1, 1);
      return;
    }
    final (tw, th) = _transformedSize;
    final imgAspect = tw / th;
    double w;
    double h;
    if (imgAspect > ratio) {
      h = 1.0;
      w = (ratio / imgAspect).clamp(_minCropFraction, 1.0);
    } else {
      w = 1.0;
      h = (imgAspect / ratio).clamp(_minCropFraction, 1.0);
    }
    _crop = Rect.fromLTWH((1 - w) / 2, (1 - h) / 2, w, h);
  }

  _DragMode _hitTestMode(Offset localPos, Rect imgRect) {
    final cropRect = Rect.fromLTWH(
      imgRect.left + _crop.left * imgRect.width,
      imgRect.top + _crop.top * imgRect.height,
      _crop.width * imgRect.width,
      _crop.height * imgRect.height,
    );
    const hitRadius = 26.0;
    if ((localPos - cropRect.topLeft).distance <= hitRadius) {
      return _DragMode.nw;
    }
    if ((localPos - cropRect.topRight).distance <= hitRadius) {
      return _DragMode.ne;
    }
    if ((localPos - cropRect.bottomLeft).distance <= hitRadius) {
      return _DragMode.sw;
    }
    if ((localPos - cropRect.bottomRight).distance <= hitRadius) {
      return _DragMode.se;
    }
    if (cropRect.contains(localPos)) {
      return _DragMode.move;
    }
    return _DragMode.move;
  }

  void _onPanStart(DragStartDetails details, Rect imgRect) {
    if (_exporting) return;
    _dragMode = _hitTestMode(details.localPosition, imgRect);
    _dragStartLocal = details.localPosition;
    _dragStartCrop = _crop;
  }

  void _onPanUpdate(DragUpdateDetails details, Rect imgRect) {
    final mode = _dragMode;
    if (mode == null || imgRect.width <= 0 || imgRect.height <= 0) return;

    final dx = (details.localPosition.dx - _dragStartLocal.dx) / imgRect.width;
    final dy = (details.localPosition.dy - _dragStartLocal.dy) / imgRect.height;
    final start = _dragStartCrop;

    setState(() {
      if (mode == _DragMode.move) {
        final nx = (start.left + dx).clamp(0.0, 1.0 - start.width);
        final ny = (start.top + dy).clamp(0.0, 1.0 - start.height);
        _crop = Rect.fromLTWH(nx, ny, start.width, start.height);
        return;
      }

      double left = start.left;
      double top = start.top;
      double right = start.right;
      double bottom = start.bottom;

      if (mode == _DragMode.nw || mode == _DragMode.sw) {
        left = (start.left + dx).clamp(0.0, right - _minCropFraction);
      }
      if (mode == _DragMode.ne || mode == _DragMode.se) {
        right = (start.right + dx).clamp(left + _minCropFraction, 1.0);
      }
      if (mode == _DragMode.nw || mode == _DragMode.ne) {
        top = (start.top + dy).clamp(0.0, bottom - _minCropFraction);
      }
      if (mode == _DragMode.sw || mode == _DragMode.se) {
        bottom = (start.bottom + dy).clamp(top + _minCropFraction, 1.0);
      }

      // 固定比例时按当前图像宽高比约束缩放结果
      final ratio = _aspectPreset.ratio;
      if (ratio != null && _naturalW > 0 && _naturalH > 0) {
        final (tw, th) = _transformedSize;
        final imgAspect = tw / th;
        final desiredW = right - left;
        double adjustedH = (desiredW * imgAspect) / ratio;
        double adjustedW = desiredW;

        final maxH = (mode == _DragMode.nw || mode == _DragMode.ne)
            ? bottom
            : 1.0 - top;
        if (adjustedH > maxH) {
          adjustedH = maxH;
          adjustedW = (adjustedH * ratio) / imgAspect;
        }
        if (adjustedW < _minCropFraction || adjustedH < _minCropFraction) {
          return;
        }

        if (mode == _DragMode.nw || mode == _DragMode.sw) {
          left = (right - adjustedW).clamp(0.0, 1.0);
        } else {
          right = (left + adjustedW).clamp(0.0, 1.0);
        }
        if (mode == _DragMode.nw || mode == _DragMode.ne) {
          top = (bottom - adjustedH).clamp(0.0, 1.0);
        } else {
          bottom = (top + adjustedH).clamp(0.0, 1.0);
        }
      }

      _crop = Rect.fromLTRB(left, top, right, bottom);
    });
  }

  void _onPanEnd(DragEndDetails details) {
    _dragMode = null;
  }

  Future<void> _confirmExport() async {
    if (_exporting) return;
    setState(() => _exporting = true);
    try {
      final lowerName = widget.fileName.toLowerCase();
      final preservePng = lowerName.endsWith('.png');
      final ext = preservePng ? 'png' : 'jpg';
      final baseName = widget.fileName.contains('.')
          ? widget.fileName.substring(0, widget.fileName.lastIndexOf('.'))
          : widget.fileName;
      final safeBase = baseName.replaceAll(RegExp(r'[\\/:*?"<>|]'), '_');

      final tempDir = await getTemporaryDirectory();
      final editedDir = Directory('${tempDir.path}/gallery_edited');
      if (!await editedDir.exists()) {
        await editedDir.create(recursive: true);
      }
      final timestamp = DateTime.now().millisecondsSinceEpoch;
      final outName = '${safeBase}_edited.$ext';
      final outPath = '${editedDir.path}/${timestamp}_$outName';

      final output = await compute(
        _processAndSaveImage,
        _ExportParams(
          sourcePath: widget.filePath,
          outputPath: outPath,
          preservePng: preservePng,
          rotationTurns: _rotationTurns,
          flipH: _flipH,
          flipV: _flipV,
          cropX: _crop.left,
          cropY: _crop.top,
          cropW: _crop.width,
          cropH: _crop.height,
        ),
      );

      if (!mounted) return;
      Navigator.of(context).pop(
        GalleryEditedImageResult(
          filePath: outPath,
          fileName: outName,
          width: output.width,
          height: output.height,
        ),
      );
    } catch (err) {
      if (mounted) {
        setState(() => _exporting = false);
        showAppToast(context, '导出编辑图片失败：$err', isError: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final (outW, outH) = _outputPixelSize;
    final (tw, th) = _transformedSize;

    return Scaffold(
      backgroundColor: const Color(0xFF0A0F1A),
      appBar: AppBar(
        backgroundColor: const Color(0xFF0A0F1A),
        foregroundColor: Colors.white,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('编辑图片', style: TextStyle(fontSize: 16)),
            if (outW > 0 && outH > 0)
              Text(
                '输出尺寸 $outW × $outH',
                style: const TextStyle(fontSize: 11.5, color: Colors.white60),
              ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: '重置全部调整',
            onPressed: _exporting ? null : _resetAll,
            icon: const Icon(Icons.restart_alt_rounded),
          ),
          Padding(
            padding: const EdgeInsets.only(right: 10),
            child: FilledButton(
              onPressed: (_exporting || _loadingMeta) ? null : _confirmExport,
              child: _exporting
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Colors.white,
                      ),
                    )
                  : const Text('确认使用'),
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          // 中央实时预览与裁切交互画布
          Expanded(
            child: _loadingMeta
                ? const Center(
                    child: CircularProgressIndicator(color: Colors.white70),
                  )
                : LayoutBuilder(
                    builder: (context, constraints) {
                      const pad = 20.0;
                      final availW = math.max(1.0, constraints.maxWidth - pad * 2);
                      final availH = math.max(1.0, constraints.maxHeight - pad * 2);
                      final aspect = tw / th;
                      double drawW = availW;
                      double drawH = drawW / aspect;
                      if (drawH > availH) {
                        drawH = availH;
                        drawW = drawH * aspect;
                      }
                      final left = (constraints.maxWidth - drawW) / 2;
                      final top = (constraints.maxHeight - drawH) / 2;
                      final imgRect = Rect.fromLTWH(left, top, drawW, drawH);

                      return GestureDetector(
                        behavior: HitTestBehavior.opaque,
                        onPanStart: (d) => _onPanStart(d, imgRect),
                        onPanUpdate: (d) => _onPanUpdate(d, imgRect),
                        onPanEnd: _onPanEnd,
                        child: Stack(
                          children: [
                            // 旋转 + 翻转后的图片渲染
                            Positioned.fromRect(
                              rect: imgRect,
                              child: ClipRect(
                                child: Transform.scale(
                                  scaleX: _flipH ? -1.0 : 1.0,
                                  scaleY: _flipV ? -1.0 : 1.0,
                                  child: RotatedBox(
                                    quarterTurns: _rotationTurns,
                                    child: Image.file(
                                      File(widget.filePath),
                                      fit: BoxFit.fill,
                                    ),
                                  ),
                                ),
                              ),
                            ),
                            // 裁切框与半透明遮罩叠加层
                            Positioned.fromRect(
                              rect: imgRect,
                              child: CustomPaint(
                                painter: _CropOverlayPainter(crop: _crop),
                              ),
                            ),
                          ],
                        ),
                      );
                    },
                  ),
          ),

          // 底部编辑工具栏
          SafeArea(
            top: false,
            child: Container(
              padding: const EdgeInsets.fromLTRB(12, 12, 12, 14),
              decoration: const BoxDecoration(
                color: Color(0xFF111827),
                border: Border(top: BorderSide(color: Colors.white12)),
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  // 裁切比例预设
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: _AspectPreset.values.map((preset) {
                        final selected = _aspectPreset == preset;
                        return Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 4),
                          child: ChoiceChip(
                            label: Text(preset.label),
                            selected: selected,
                            onSelected: _exporting
                                ? null
                                : (_) => setState(() => _applyAspectPreset(preset)),
                            visualDensity: VisualDensity.compact,
                            labelStyle: TextStyle(
                              fontSize: 12,
                              color: selected ? Colors.black : Colors.white70,
                              fontWeight: FontWeight.w600,
                            ),
                            selectedColor: const Color(0xFF38BDF8),
                            backgroundColor: const Color(0xFF1F2937),
                          ),
                        );
                      }).toList(),
                    ),
                  ),
                  const SizedBox(height: 10),
                  // 旋转与翻转操作按钮
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                    children: [
                      _ToolAction(
                        icon: Icons.rotate_90_degrees_ccw_rounded,
                        label: '左转90°',
                        onTap: _exporting ? null : () => _rotateBy(-1),
                      ),
                      _ToolAction(
                        icon: Icons.rotate_90_degrees_cw_rounded,
                        label: '右转90°',
                        onTap: _exporting ? null : () => _rotateBy(1),
                      ),
                      _ToolAction(
                        icon: Icons.flip_rounded,
                        label: '水平翻转',
                        active: _flipH,
                        onTap: _exporting
                            ? null
                            : () => setState(() => _flipH = !_flipH),
                      ),
                      _ToolAction(
                        icon: Icons.flip_camera_android_rounded,
                        label: '垂直翻转',
                        active: _flipV,
                        onTap: _exporting
                            ? null
                            : () => setState(() => _flipV = !_flipV),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ToolAction extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool active;
  final VoidCallback? onTap;

  const _ToolAction({
    required this.icon,
    required this.label,
    this.active = false,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final color = active ? const Color(0xFF38BDF8) : Colors.white;
    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 22, color: color),
            const SizedBox(height: 4),
            Text(
              label,
              style: TextStyle(fontSize: 11.5, color: color),
            ),
          ],
        ),
      ),
    );
  }
}

/// 裁切遮罩、三分辅助线与四角手柄绘制器
class _CropOverlayPainter extends CustomPainter {
  final Rect crop;

  const _CropOverlayPainter({required this.crop});

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Rect.fromLTWH(
      crop.left * size.width,
      crop.top * size.height,
      crop.width * size.width,
      crop.height * size.height,
    );

    // 外部半透明遮罩（PathOperation.difference 镂空裁切区域）
    final outer = Path()..addRect(Offset.zero & size);
    final inner = Path()..addRect(rect);
    final mask = Path.combine(PathOperation.difference, outer, inner);
    canvas.drawPath(
      mask,
      Paint()..color = Colors.black.withValues(alpha: 0.56),
    );

    // 裁切框白边
    canvas.drawRect(
      rect,
      Paint()
        ..color = Colors.white
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.6,
    );

    // 三分参考线
    final gridPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.35)
      ..strokeWidth = 0.8;
    for (int i = 1; i <= 2; i++) {
      final dx = rect.left + rect.width * i / 3;
      final dy = rect.top + rect.height * i / 3;
      canvas.drawLine(Offset(dx, rect.top), Offset(dx, rect.bottom), gridPaint);
      canvas.drawLine(Offset(rect.left, dy), Offset(rect.right, dy), gridPaint);
    }

    // 四角加粗 L 型手柄
    const cornerLen = 18.0;
    final handlePaint = Paint()
      ..color = const Color(0xFF38BDF8)
      ..strokeWidth = 3.5
      ..strokeCap = StrokeCap.round;

    // 左上
    canvas.drawLine(rect.topLeft, rect.topLeft + const Offset(cornerLen, 0), handlePaint);
    canvas.drawLine(rect.topLeft, rect.topLeft + const Offset(0, cornerLen), handlePaint);
    // 右上
    canvas.drawLine(rect.topRight, rect.topRight + const Offset(-cornerLen, 0), handlePaint);
    canvas.drawLine(rect.topRight, rect.topRight + const Offset(0, cornerLen), handlePaint);
    // 左下
    canvas.drawLine(rect.bottomLeft, rect.bottomLeft + const Offset(cornerLen, 0), handlePaint);
    canvas.drawLine(rect.bottomLeft, rect.bottomLeft + const Offset(0, -cornerLen), handlePaint);
    // 右下
    canvas.drawLine(rect.bottomRight, rect.bottomRight + const Offset(-cornerLen, 0), handlePaint);
    canvas.drawLine(rect.bottomRight, rect.bottomRight + const Offset(0, -cornerLen), handlePaint);
  }

  @override
  bool shouldRepaint(covariant _CropOverlayPainter oldDelegate) =>
      oldDelegate.crop != crop;
}
