import 'package:flutter/material.dart';
import 'package:open_filex/open_filex.dart';
import '../../core/network/api_error.dart';
import '../../core/widgets/common_widgets.dart';
import '../../models/gallery_models.dart';
import '../../services/gallery_api.dart';

/// 全屏沉浸式图片预览页（支持左右滑动切换与双指缩放）
class GalleryPreviewScreen extends StatefulWidget {
  final List<GalleryImageDTO> items;
  final int initialIndex;
  final Future<void> Function(GalleryImageDTO item)? onOpenDetail;

  const GalleryPreviewScreen({
    super.key,
    required this.items,
    this.initialIndex = 0,
    this.onOpenDetail,
  });

  @override
  State<GalleryPreviewScreen> createState() => _GalleryPreviewScreenState();
}

class _GalleryPreviewScreenState extends State<GalleryPreviewScreen> {
  late final PageController _pageController;
  late int _currentIndex;
  bool _showOverlay = true;
  bool _downloading = false;

  @override
  void initState() {
    super.initState();
    _currentIndex = widget.initialIndex.clamp(0, widget.items.length - 1);
    _pageController = PageController(initialPage: _currentIndex);
  }

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  GalleryImageDTO get _currentItem => widget.items[_currentIndex];

  Future<void> _downloadCurrent() async {
    if (_downloading) return;
    setState(() => _downloading = true);
    try {
      final file = await GalleryApi.downloadOriginalImage(_currentItem);
      if (!mounted) return;
      showAppToast(context, '已下载原图，正在打开...');
      await OpenFilex.open(file.path);
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _downloading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final item = _currentItem;
    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(
        children: [
          // 图片左右切换与双指缩放画布
          GestureDetector(
            onTap: () => setState(() => _showOverlay = !_showOverlay),
            child: PageView.builder(
              controller: _pageController,
              itemCount: widget.items.length,
              onPageChanged: (idx) => setState(() => _currentIndex = idx),
              itemBuilder: (context, index) {
                final entry = widget.items[index];
                final url = entry.resolvedOriginalUrl.isNotEmpty
                    ? entry.resolvedOriginalUrl
                    : entry.resolvedThumbUrl;
                return InteractiveViewer(
                  minScale: 0.8,
                  maxScale: 4.5,
                  child: Center(
                    child: Image.network(
                      url,
                      fit: BoxFit.contain,
                      loadingBuilder: (ctx, child, progress) {
                        if (progress == null) return child;
                        // 原图加载期间优先展示缩略图占位，避免黑屏闪烁
                        return Stack(
                          alignment: Alignment.center,
                          children: [
                            if (entry.resolvedThumbUrl.isNotEmpty)
                              Image.network(
                                entry.resolvedThumbUrl,
                                fit: BoxFit.contain,
                              ),
                            const CircularProgressIndicator(
                              color: Colors.white70,
                              strokeWidth: 2.2,
                            ),
                          ],
                        );
                      },
                      errorBuilder: (_, _, _) => const Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.broken_image_rounded,
                            color: Colors.white54,
                            size: 48,
                          ),
                          SizedBox(height: 8),
                          Text(
                            '图片加载失败',
                            style: TextStyle(color: Colors.white70),
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
          ),

          // 顶部信息与操作栏
          if (_showOverlay)
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              child: Container(
                padding: EdgeInsets.only(
                  top: MediaQuery.of(context).padding.top + 6,
                  left: 8,
                  right: 8,
                  bottom: 12,
                ),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [Colors.black87, Colors.transparent],
                  ),
                ),
                child: Row(
                  children: [
                    IconButton(
                      tooltip: '返回',
                      onPressed: () => Navigator.of(context).pop(),
                      icon: const Icon(Icons.arrow_back_rounded, color: Colors.white),
                    ),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${_currentIndex + 1} / ${widget.items.length}',
                            style: const TextStyle(
                              color: Colors.white70,
                              fontSize: 12,
                            ),
                          ),
                          Text(
                            item.originalName.isNotEmpty
                                ? item.originalName
                                : '未命名图片',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 15,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: '下载原图',
                      onPressed: _downloading ? null : _downloadCurrent,
                      icon: _downloading
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : const Icon(Icons.download_rounded, color: Colors.white),
                    ),
                    if (widget.onOpenDetail != null)
                      IconButton(
                        tooltip: '详情与编辑',
                        onPressed: () async {
                          final cb = widget.onOpenDetail!;
                          Navigator.of(context).pop();
                          await cb(item);
                        },
                        icon: const Icon(Icons.info_outline_rounded, color: Colors.white),
                      ),
                  ],
                ),
              ),
            ),

          // 底部备注摘要栏
          if (_showOverlay && item.remark.trim().isNotEmpty)
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: Container(
                padding: EdgeInsets.fromLTRB(
                  16,
                  18,
                  16,
                  MediaQuery.of(context).padding.bottom + 14,
                ),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.bottomCenter,
                    end: Alignment.topCenter,
                    colors: [Colors.black87, Colors.transparent],
                  ),
                ),
                child: Text(
                  item.remark.trim(),
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: Colors.white, fontSize: 13.5),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
