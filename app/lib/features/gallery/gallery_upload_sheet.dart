import 'dart:io';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../models/gallery_models.dart';
import '../../services/gallery_api.dart';
import 'gallery_image_editor_screen.dart';

/// 待上传文件编辑草稿
class _DraftUploadFile {
  XFile file;
  bool edited = false;
  final TextEditingController remarkCtrl = TextEditingController();

  _DraftUploadFile(this.file);

  void dispose() {
    remarkCtrl.dispose();
  }
}

/// 弹出图库上传底部抽屉（支持相册多选/拍照、存储位置切换、统一分类与逐张备注）
Future<bool?> showGalleryUploadSheet(
  BuildContext context, {
  GalleryConfigStatusDTO? config,
  List<GalleryCategoryDTO> categories = const [],
}) {
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    showDragHandle: true,
    builder: (_) => _GalleryUploadSheet(
      config: config,
      categories: categories,
    ),
  );
}

class _GalleryUploadSheet extends StatefulWidget {
  final GalleryConfigStatusDTO? config;
  final List<GalleryCategoryDTO> categories;

  const _GalleryUploadSheet({
    this.config,
    this.categories = const [],
  });

  @override
  State<_GalleryUploadSheet> createState() => _GalleryUploadSheetState();
}

class _GalleryUploadSheetState extends State<_GalleryUploadSheet> {
  final ImagePicker _picker = ImagePicker();
  final List<_DraftUploadFile> _drafts = [];
  late final TextEditingController _categoryCtrl;
  GalleryStorageType _storageType = GalleryStorageType.server;
  bool _uploading = false;

  @override
  void initState() {
    super.initState();
    _categoryCtrl = TextEditingController(
      text: widget.config?.defaultCategory ?? '图片',
    );
  }

  @override
  void dispose() {
    _categoryCtrl.dispose();
    for (final d in _drafts) {
      d.dispose();
    }
    super.dispose();
  }

  Future<void> _pickFromGallery() async {
    try {
      final picked = await _picker.pickMultiImage(imageQuality: 95);
      if (picked.isEmpty || !mounted) return;
      final remaining = 30 - _drafts.length;
      if (remaining <= 0) {
        showAppToast(context, '单次最多上传 30 张图片', isError: true);
        return;
      }
      final accepted = picked.take(remaining);
      setState(() {
        for (final file in accepted) {
          _drafts.add(_DraftUploadFile(file));
        }
      });
      if (picked.length > remaining) {
        showAppToast(context, '已达到单次 30 张上限，仅添加前 $remaining 张');
      }
    } catch (err) {
      if (mounted) {
        showAppToast(context, '选择图片失败：$err', isError: true);
      }
    }
  }

  Future<void> _pickFromCamera() async {
    try {
      final picked = await _picker.pickImage(
        source: ImageSource.camera,
        imageQuality: 95,
      );
      if (picked == null || !mounted) return;
      if (_drafts.length >= 30) {
        showAppToast(context, '单次最多上传 30 张图片', isError: true);
        return;
      }
      setState(() {
        _drafts.add(_DraftUploadFile(picked));
      });
    } catch (err) {
      if (mounted) {
        showAppToast(context, '调用相机失败：$err', isError: true);
      }
    }
  }

  void _removeDraft(int index) {
    final removed = _drafts.removeAt(index);
    removed.dispose();
    setState(() {});
  }

  Future<void> _editDraft(int index) async {
    if (_uploading) return;
    final draft = _drafts[index];
    final result = await Navigator.of(context).push<GalleryEditedImageResult>(
      MaterialPageRoute<GalleryEditedImageResult>(
        builder: (_) => GalleryImageEditorScreen(
          filePath: draft.file.path,
          fileName: draft.file.name,
        ),
      ),
    );
    if (result == null || !mounted) return;
    setState(() {
      draft.file = XFile(result.filePath, name: result.fileName);
      draft.edited = true;
    });
  }

  Future<void> _submitUpload() async {
    if (_drafts.isEmpty || _uploading) return;
    final category = _categoryCtrl.text.trim().isEmpty
        ? (widget.config?.defaultCategory ?? '图片')
        : _categoryCtrl.text.trim();

    setState(() => _uploading = true);
    try {
      final items = _drafts
          .map(
            (d) => GalleryUploadItem(
              filePath: d.file.path,
              fileName: d.file.name,
              category: category,
              remark: d.remarkCtrl.text.trim(),
            ),
          )
          .toList();

      final uploaded = await GalleryApi.uploadImages(
        items: items,
        storageType: _storageType,
        defaultCategory: category,
      );
      if (!mounted) return;
      showAppToast(context, '成功上传 ${uploaded.length} 张图片');
      Navigator.of(context).pop(true);
    } catch (err) {
      if (mounted) {
        setState(() => _uploading = false);
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    final qiniuEnabled = widget.config?.qiniuEnabled ?? false;
    final maxSizeMb = widget.config?.maxFileSizeMb ?? 20;
    final categoryNames = widget.categories
        .map((c) => c.name)
        .where((n) => n.isNotEmpty)
        .toList();

    return Padding(
      padding: EdgeInsets.only(
        bottom: MediaQuery.of(context).viewInsets.bottom,
      ),
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.of(context).size.height * 0.86,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // 标题栏
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 0, 18, 10),
              child: Row(
                children: [
                  Icon(Icons.cloud_upload_rounded, color: palette.accent, size: 22),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      '上传图片（已选 ${_drafts.length} 张）',
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                        color: palette.textPrimary,
                      ),
                    ),
                  ),
                  Text(
                    '≤${maxSizeMb}MB/张',
                    style: TextStyle(fontSize: 11.5, color: palette.textSecondary),
                  ),
                ],
              ),
            ),
            const Divider(height: 1),

            // 可滚动配置与预览区域
            Flexible(
              child: ListView(
                shrinkWrap: true,
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
                children: [
                  // 选取入口按钮
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: _uploading ? null : _pickFromGallery,
                          icon: const Icon(Icons.photo_library_outlined, size: 18),
                          label: const Text('从相册多选'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: _uploading ? null : _pickFromCamera,
                          icon: const Icon(Icons.camera_alt_outlined, size: 18),
                          label: const Text('拍照上传'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),

                  // 存储目标切换
                  Text(
                    '存储位置',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: palette.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 6),
                  SegmentedButton<GalleryStorageType>(
                    segments: [
                      const ButtonSegment(
                        value: GalleryStorageType.server,
                        label: Text('服务器'),
                        icon: Icon(Icons.dns_outlined, size: 16),
                      ),
                      ButtonSegment(
                        value: GalleryStorageType.qiniu,
                        enabled: qiniuEnabled,
                        label: Text(qiniuEnabled ? '七牛云' : '七牛云（未配置）'),
                        icon: const Icon(Icons.cloud_outlined, size: 16),
                      ),
                    ],
                    selected: {_storageType},
                    onSelectionChanged: _uploading
                        ? null
                        : (values) => setState(() => _storageType = values.first),
                  ),
                  const SizedBox(height: 14),

                  // 默认分类
                  TextField(
                    controller: _categoryCtrl,
                    enabled: !_uploading,
                    decoration: const InputDecoration(
                      labelText: '图片分类',
                      hintText: '默认「图片」，可自定义新分类',
                      prefixIcon: Icon(Icons.folder_outlined, size: 20),
                    ),
                  ),
                  if (categoryNames.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: categoryNames.take(10).map((name) {
                        final selected = _categoryCtrl.text.trim() == name;
                        return ChoiceChip(
                          label: Text(name, style: const TextStyle(fontSize: 12)),
                          selected: selected,
                          visualDensity: VisualDensity.compact,
                          onSelected: _uploading
                              ? null
                              : (_) => setState(() => _categoryCtrl.text = name),
                        );
                      }).toList(),
                    ),
                  ],

                  // 已选图片列表与逐张备注
                  if (_drafts.isNotEmpty) ...[
                    const SizedBox(height: 14),
                    Text(
                      '待上传列表',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: palette.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 8),
                    ...List.generate(_drafts.length, (idx) {
                      final draft = _drafts[idx];
                      return Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: palette.inputFill,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: palette.glassBorder),
                        ),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            GestureDetector(
                              onTap: _uploading ? null : () => _editDraft(idx),
                              child: Stack(
                                children: [
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(10),
                                    child: Image.file(
                                      File(draft.file.path),
                                      width: 64,
                                      height: 64,
                                      fit: BoxFit.cover,
                                      errorBuilder: (_, _, _) => Container(
                                        width: 64,
                                        height: 64,
                                        color: Colors.black12,
                                        child: const Icon(Icons.image_outlined),
                                      ),
                                    ),
                                  ),
                                  if (draft.edited)
                                    Positioned(
                                      left: 2,
                                      bottom: 2,
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 4,
                                          vertical: 1,
                                        ),
                                        decoration: BoxDecoration(
                                          color: palette.accent,
                                          borderRadius: BorderRadius.circular(4),
                                        ),
                                        child: const Text(
                                          '已编辑',
                                          style: TextStyle(
                                            fontSize: 9,
                                            color: Colors.white,
                                            fontWeight: FontWeight.w600,
                                          ),
                                        ),
                                      ),
                                    ),
                                ],
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    draft.file.name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 12.5,
                                      fontWeight: FontWeight.w600,
                                      color: palette.textPrimary,
                                    ),
                                  ),
                                  const SizedBox(height: 6),
                                  TextField(
                                    controller: draft.remarkCtrl,
                                    enabled: !_uploading,
                                    style: const TextStyle(fontSize: 12.5),
                                    decoration: const InputDecoration(
                                      isDense: true,
                                      hintText: '可选备注...',
                                      contentPadding: EdgeInsets.symmetric(
                                        horizontal: 10,
                                        vertical: 8,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                IconButton(
                                  tooltip: '移除',
                                  visualDensity: VisualDensity.compact,
                                  onPressed:
                                      _uploading ? null : () => _removeDraft(idx),
                                  icon: Icon(
                                    Icons.close_rounded,
                                    size: 18,
                                    color: palette.textSecondary,
                                  ),
                                ),
                                IconButton(
                                  tooltip: '编辑图片',
                                  visualDensity: VisualDensity.compact,
                                  onPressed:
                                      _uploading ? null : () => _editDraft(idx),
                                  icon: Icon(
                                    Icons.crop_rotate_rounded,
                                    size: 18,
                                    color: palette.accent,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      );
                    }),
                  ] else ...[
                    const SizedBox(height: 18),
                    Center(
                      child: Text(
                        '请选择要上传的图片，上传后会自动生成缩略图并执行 OCR 识别',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 12.5,
                          color: palette.textSecondary,
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                ],
              ),
            ),

            // 底部提交按钮
            const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 14),
              child: FilledButton.icon(
                onPressed: (_drafts.isEmpty || _uploading) ? null : _submitUpload,
                icon: _uploading
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      )
                    : const Icon(Icons.upload_rounded, size: 18),
                label: Text(
                  _uploading
                      ? '正在上传...'
                      : '开始上传（${_drafts.length}）',
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
