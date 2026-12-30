import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:open_filex/open_filex.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/gallery_models.dart';
import '../../services/gallery_api.dart';
import 'gallery_preview_screen.dart';

/// 图库图片详情与编辑页面（查看原图、编辑分类/备注、OCR 识别结果与重试、下载与删除）
class GalleryDetailScreen extends StatefulWidget {
  final GalleryImageDTO initialItem;
  final List<GalleryCategoryDTO> categories;
  final List<GalleryImageDTO>? previewList;

  const GalleryDetailScreen({
    super.key,
    required this.initialItem,
    this.categories = const [],
    this.previewList,
  });

  @override
  State<GalleryDetailScreen> createState() => _GalleryDetailScreenState();
}

class _GalleryDetailScreenState extends State<GalleryDetailScreen> {
  late GalleryImageDTO _item;
  late final TextEditingController _categoryCtrl;
  late final TextEditingController _remarkCtrl;

  bool _saving = false;
  bool _retryingOcr = false;
  bool _downloading = false;
  double? _downloadProgress;
  bool _deleting = false;
  bool _changed = false;

  @override
  void initState() {
    super.initState();
    _item = widget.initialItem;
    _categoryCtrl = TextEditingController(text: _item.category);
    _remarkCtrl = TextEditingController(text: _item.remark);
  }

  @override
  void dispose() {
    _categoryCtrl.dispose();
    _remarkCtrl.dispose();
    super.dispose();
  }

  Color _ocrStatusColor(GalleryOcrStatus status, bool isDay) {
    switch (status) {
      case GalleryOcrStatus.completed:
        return isDay ? const Color(0xFF059669) : const Color(0xFF34D399);
      case GalleryOcrStatus.processing:
        return isDay ? const Color(0xFF0284C7) : const Color(0xFF38BDF8);
      case GalleryOcrStatus.failed:
        return isDay ? const Color(0xFFE11D48) : const Color(0xFFFB7185);
      case GalleryOcrStatus.pending:
        return isDay ? const Color(0xFFD97706) : const Color(0xFFFBBF24);
      case GalleryOcrStatus.skipped:
        return isDay ? const Color(0xFF64748B) : Colors.white60;
    }
  }

  Future<void> _saveDetail() async {
    if (_saving) return;
    final category = _categoryCtrl.text.trim().isEmpty
        ? '图片'
        : _categoryCtrl.text.trim();
    setState(() => _saving = true);
    try {
      final updated = await GalleryApi.updateImage(
        _item.id,
        category: category,
        remark: _remarkCtrl.text,
      );
      if (!mounted) return;
      setState(() {
        _item = updated;
        _categoryCtrl.text = updated.category;
        _remarkCtrl.text = updated.remark;
        _changed = true;
      });
      showAppToast(context, '已保存修改');
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _retryOcr() async {
    if (_retryingOcr) return;
    setState(() => _retryingOcr = true);
    try {
      final updated = await GalleryApi.retryOcr(_item.id);
      if (!mounted) return;
      setState(() {
        _item = updated;
        _changed = true;
      });
      showAppToast(context, '已重新触发 OCR 识别');
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _retryingOcr = false);
    }
  }

  Future<void> _downloadOriginal() async {
    if (_downloading) return;
    setState(() {
      _downloading = true;
      _downloadProgress = 0;
    });
    try {
      final file = await GalleryApi.downloadOriginalImage(
        _item,
        onProgress: (received, total) {
          if (mounted && total > 0) {
            setState(() => _downloadProgress = received / total);
          }
        },
      );
      if (!mounted) return;
      showAppToast(context, '原图已下载，正在打开...');
      await OpenFilex.open(file.path);
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) {
        setState(() {
          _downloading = false;
          _downloadProgress = null;
        });
      }
    }
  }

  Future<void> _deleteImage() async {
    final confirmed = await showConfirmDialog(
      context,
      title: '删除图片',
      content: '确定要删除「${_item.originalName.isNotEmpty ? _item.originalName : '该图片'}」吗？删除后原图与缩略图将一并清理。',
      confirmText: '删除',
      destructive: true,
    );
    if (!confirmed || !mounted) return;

    setState(() => _deleting = true);
    try {
      await GalleryApi.deleteImage(_item.id);
      if (!mounted) return;
      showAppToast(context, '图片已删除');
      Navigator.of(context).pop(true);
    } catch (err) {
      if (mounted) {
        setState(() => _deleting = false);
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    }
  }

  void _openFullPreview() {
    final list = (widget.previewList != null && widget.previewList!.isNotEmpty)
        ? widget.previewList!
        : [_item];
    final idx = list.indexWhere((e) => e.id == _item.id);
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => GalleryPreviewScreen(
          items: list,
          initialIndex: idx >= 0 ? idx : 0,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    final ocrColor = _ocrStatusColor(_item.ocrStatus, palette.isDay);
    final categoryNames = widget.categories
        .map((c) => c.name)
        .where((n) => n.isNotEmpty)
        .toList();

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) {
          Navigator.of(context).pop(_changed);
        }
      },
      child: LakeScaffold(
        appBar: AppBar(
          leading: BackButton(
            onPressed: () => Navigator.of(context).pop(_changed),
          ),
          title: const Text('图片详情'),
          actions: [
            IconButton(
              tooltip: '下载原图',
              onPressed: _downloading ? null : _downloadOriginal,
              icon: _downloading
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.download_rounded),
            ),
            IconButton(
              tooltip: '删除图片',
              onPressed: _deleting ? null : _deleteImage,
              icon: Icon(Icons.delete_outline_rounded, color: palette.danger),
            ),
          ],
        ),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
          children: [
            // 图片预览卡片（点击全屏缩放浏览）
            GlassCard(
              borderRadius: 20,
              padding: const EdgeInsets.all(8),
              onTap: _openFullPreview,
              child: Stack(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(14),
                    child: Container(
                      width: double.infinity,
                      constraints: const BoxConstraints(maxHeight: 340),
                      color: palette.isDay
                          ? const Color(0xFFE2E8F0)
                          : const Color(0xFF0B1628),
                      child: Image.network(
                        _item.resolvedThumbUrl.isNotEmpty
                            ? _item.resolvedThumbUrl
                            : _item.resolvedOriginalUrl,
                        fit: BoxFit.contain,
                        errorBuilder: (_, _, _) => const SizedBox(
                          height: 180,
                          child: Center(
                            child: Icon(Icons.broken_image_rounded, size: 42),
                          ),
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    right: 10,
                    bottom: 10,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: Colors.black54,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.fullscreen_rounded, size: 15, color: Colors.white),
                          SizedBox(width: 4),
                          Text(
                            '查看原图',
                            style: TextStyle(color: Colors.white, fontSize: 11.5),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),

            if (_downloading && _downloadProgress != null) ...[
              const SizedBox(height: 10),
              LinearProgressIndicator(value: _downloadProgress),
            ],

            const SizedBox(height: 14),

            // 图片元信息卡片
            GlassCard(
              borderRadius: 18,
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    _item.originalName.isNotEmpty ? _item.originalName : '未命名图片',
                    style: TextStyle(
                      fontSize: 15.5,
                      fontWeight: FontWeight.w700,
                      color: palette.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      StatusBadge(
                        label: _item.storageType.label,
                        icon: _item.storageType == GalleryStorageType.qiniu
                            ? Icons.cloud_outlined
                            : Icons.dns_outlined,
                        color: _item.storageType == GalleryStorageType.qiniu
                            ? palette.accent
                            : const Color(0xFF0EA5E9),
                      ),
                      StatusBadge(
                        label: _item.ocrStatus.label,
                        icon: Icons.document_scanner_outlined,
                        color: ocrColor,
                      ),
                      if (_item.width > 0 && _item.height > 0)
                        StatusBadge(
                          label: '${_item.width} × ${_item.height}',
                          color: palette.textSecondary,
                        ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  _MetaRow(label: '原图大小', value: formatGalleryBytes(_item.originalSize)),
                  const SizedBox(height: 6),
                  _MetaRow(label: '缩略图大小', value: formatGalleryBytes(_item.thumbSize)),
                  const SizedBox(height: 6),
                  _MetaRow(label: '上传时间', value: formatLocalDateTime(_item.createdAt)),
                ],
              ),
            ),

            const SizedBox(height: 14),

            // 分类与备注编辑卡片
            GlassCard(
              borderRadius: 18,
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    '分类与备注',
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      color: palette.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _categoryCtrl,
                    decoration: const InputDecoration(
                      labelText: '分类名称',
                      hintText: '输入或点选下方已有分类',
                      prefixIcon: Icon(Icons.folder_outlined, size: 20),
                    ),
                  ),
                  if (categoryNames.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: categoryNames.take(12).map((name) {
                        final selected = _categoryCtrl.text.trim() == name;
                        return ChoiceChip(
                          label: Text(name, style: const TextStyle(fontSize: 12)),
                          selected: selected,
                          visualDensity: VisualDensity.compact,
                          onSelected: (_) => setState(() => _categoryCtrl.text = name),
                        );
                      }).toList(),
                    ),
                  ],
                  const SizedBox(height: 12),
                  TextField(
                    controller: _remarkCtrl,
                    maxLines: 3,
                    maxLength: 2000,
                    decoration: const InputDecoration(
                      labelText: '备注说明',
                      hintText: '可输入图片说明、标签或检索关键字...',
                      alignLabelWithHint: true,
                    ),
                  ),
                  const SizedBox(height: 6),
                  FilledButton.icon(
                    onPressed: _saving ? null : _saveDetail,
                    icon: _saving
                        ? const SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        : const Icon(Icons.save_outlined, size: 18),
                    label: Text(_saving ? '保存中...' : '保存修改'),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 14),

            // OCR 文字识别结果卡片
            GlassCard(
              borderRadius: 18,
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Icon(Icons.document_scanner_rounded, size: 18, color: palette.accent),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          'OCR 识别文本',
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                            color: palette.textPrimary,
                          ),
                        ),
                      ),
                      if (_item.ocrText.trim().isNotEmpty)
                        IconButton(
                          tooltip: '复制识别文本',
                          visualDensity: VisualDensity.compact,
                          onPressed: () async {
                            await Clipboard.setData(
                              ClipboardData(text: _item.ocrText),
                            );
                            if (context.mounted) {
                              showAppToast(context, '已复制 OCR 文本');
                            }
                          },
                          icon: const Icon(Icons.copy_rounded, size: 18),
                        ),
                      TextButton.icon(
                        onPressed: _retryingOcr ? null : _retryOcr,
                        icon: _retryingOcr
                            ? const SizedBox(
                                width: 14,
                                height: 14,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : const Icon(Icons.refresh_rounded, size: 16),
                        label: const Text('重新识别'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  if (_item.ocrText.trim().isNotEmpty)
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: palette.inputFill,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: palette.glassBorder),
                      ),
                      child: SelectableText(
                        _item.ocrText.trim(),
                        style: TextStyle(
                          fontSize: 13.5,
                          height: 1.5,
                          color: palette.textPrimary,
                        ),
                      ),
                    )
                  else if (_item.ocrStatus == GalleryOcrStatus.failed &&
                      (_item.ocrError?.trim().isNotEmpty ?? false))
                    Text(
                      '识别失败：${_item.ocrError!.trim()}',
                      style: TextStyle(fontSize: 13, color: palette.danger),
                    )
                  else
                    Text(
                      '暂无识别结果（状态：${_item.ocrStatus.label}）',
                      style: TextStyle(fontSize: 13, color: palette.textSecondary),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MetaRow extends StatelessWidget {
  final String label;
  final String value;

  const _MetaRow({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    return Row(
      children: [
        SizedBox(
          width: 78,
          child: Text(
            label,
            style: TextStyle(fontSize: 12.5, color: palette.textSecondary),
          ),
        ),
        Expanded(
          child: Text(
            value,
            style: TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w600,
              color: palette.textPrimary,
            ),
          ),
        ),
      ],
    );
  }
}
