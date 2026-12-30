import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/filter_drawer.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/gallery_models.dart';
import '../../services/gallery_api.dart';
import 'gallery_detail_screen.dart';
import 'gallery_preview_screen.dart';
import 'gallery_upload_sheet.dart';

/// 图库管理主页面
/// - 采用双列最短列瀑布流展示缩略图（基于后端返回的 thumbWidth/thumbHeight）
/// - 全部筛选条件（关键字、分类、存储位置、OCR 状态）统一收进 endDrawer
/// - 支持上拉分页加载、下拉刷新、上传、详情编辑、全屏缩放预览与批量删除
class GalleryScreen extends StatefulWidget {
  const GalleryScreen({super.key});

  @override
  State<GalleryScreen> createState() => _GalleryScreenState();
}

class _GalleryScreenState extends State<GalleryScreen> {
  final _scrollController = ScrollController();
  final _keywordCtrl = TextEditingController();

  GalleryConfigStatusDTO? _config;
  List<GalleryCategoryDTO> _categories = [];
  List<GalleryImageDTO> _items = [];
  int _total = 0;
  int _page = 1;
  bool _hasMore = false;
  bool _loading = false;
  bool _loadingMore = false;

  // 当前生效筛选条件
  String _keyword = '';
  String _selectedCategory = '';
  GalleryStorageType? _storageFilter;
  GalleryOcrStatus? _ocrFilter;

  // 抽屉草稿筛选条件
  String _draftCategory = '';
  GalleryStorageType? _draftStorage;
  GalleryOcrStatus? _draftOcr;

  // 批量选择模式
  bool _selectMode = false;
  final Set<String> _selectedIds = {};

  bool get _hasActiveFilters =>
      _keyword.trim().isNotEmpty ||
      _selectedCategory.isNotEmpty ||
      _storageFilter != null ||
      _ocrFilter != null;

  @override
  void initState() {
    super.initState();
    _scrollController.addListener(_onScroll);
    _refreshAll();
  }

  @override
  void dispose() {
    _scrollController.removeListener(_onScroll);
    _scrollController.dispose();
    _keywordCtrl.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (!_hasMore || _loading || _loadingMore) return;
    if (_scrollController.position.pixels >=
        _scrollController.position.maxScrollExtent - 320) {
      _loadList(page: _page + 1, append: true);
    }
  }

  Future<void> _refreshMeta() async {
    try {
      final results = await Future.wait([
        GalleryApi.getConfig(),
        GalleryApi.listCategories(),
      ]);
      if (!mounted) return;
      setState(() {
        _config = results[0] as GalleryConfigStatusDTO;
        _categories = results[1] as List<GalleryCategoryDTO>;
      });
    } catch (_) {
      // 元信息加载失败不影响主列表提示
    }
  }

  Future<void> _loadList({required int page, required bool append}) async {
    setState(() {
      if (append) {
        _loadingMore = true;
      } else {
        _loading = true;
      }
    });
    try {
      final res = await GalleryApi.listImages(
        category: _selectedCategory.isEmpty ? null : _selectedCategory,
        storageType: _storageFilter,
        ocrStatus: _ocrFilter,
        keyword: _keyword.trim().isEmpty ? null : _keyword.trim(),
        page: page,
        pageSize: 24,
      );
      if (!mounted) return;
      setState(() {
        _items = append ? [..._items, ...res.items] : res.items;
        _total = res.total;
        _page = res.page;
        _hasMore = res.hasMore;
      });
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
          _loadingMore = false;
        });
      }
    }
  }

  Future<void> _refreshAll() async {
    await Future.wait([
      _refreshMeta(),
      _loadList(page: 1, append: false),
    ]);
  }

  void _openFilterDrawer(BuildContext buttonContext) {
    setState(() {
      _keywordCtrl.text = _keyword;
      _draftCategory = _selectedCategory;
      _draftStorage = _storageFilter;
      _draftOcr = _ocrFilter;
    });
    Scaffold.of(buttonContext).openEndDrawer();
  }

  void _applyFilters() {
    setState(() {
      _keyword = _keywordCtrl.text.trim();
      _selectedCategory = _draftCategory;
      _storageFilter = _draftStorage;
      _ocrFilter = _draftOcr;
    });
    _loadList(page: 1, append: false);
  }

  void _resetFilters() {
    setState(() {
      _keywordCtrl.clear();
      _keyword = '';
      _selectedCategory = '';
      _storageFilter = null;
      _ocrFilter = null;
      _draftCategory = '';
      _draftStorage = null;
      _draftOcr = null;
    });
    _loadList(page: 1, append: false);
  }

  void _toggleSelect(String id) {
    setState(() {
      if (_selectedIds.contains(id)) {
        _selectedIds.remove(id);
      } else {
        _selectedIds.add(id);
      }
    });
  }

  void _toggleSelectMode() {
    setState(() {
      _selectMode = !_selectMode;
      if (!_selectMode) {
        _selectedIds.clear();
      }
    });
  }

  Future<void> _batchDelete() async {
    if (_selectedIds.isEmpty) return;
    final confirmed = await showConfirmDialog(
      context,
      title: '批量删除图片',
      content: '确定要删除选中的 ${_selectedIds.length} 张图片吗？此操作不可撤销。',
      confirmText: '删除',
      destructive: true,
    );
    if (!confirmed || !mounted) return;

    try {
      final deleted = await GalleryApi.batchDeleteImages(_selectedIds.toList());
      if (!mounted) return;
      showAppToast(context, '已删除 $deleted 张图片');
      setState(() {
        _selectedIds.clear();
        _selectMode = false;
      });
      await _refreshAll();
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    }
  }

  Future<void> _openUpload() async {
    final uploaded = await showGalleryUploadSheet(
      context,
      config: _config,
      categories: _categories,
    );
    if (uploaded == true && mounted) {
      await _refreshAll();
    }
  }

  Future<void> _openDetail(GalleryImageDTO item) async {
    final changed = await Navigator.of(context).push<bool>(
      MaterialPageRoute<bool>(
        builder: (_) => GalleryDetailScreen(
          initialItem: item,
          categories: _categories,
          previewList: _items,
        ),
      ),
    );
    if (changed == true && mounted) {
      await _refreshAll();
    }
  }

  void _openPreview(GalleryImageDTO item) {
    final idx = _items.indexWhere((e) => e.id == item.id);
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => GalleryPreviewScreen(
          items: _items,
          initialIndex: idx >= 0 ? idx : 0,
          onOpenDetail: _openDetail,
        ),
      ),
    );
  }

  /// 将图片按最短列贪心分桶，生成双列瀑布流
  (List<GalleryImageDTO>, List<GalleryImageDTO>) _buildColumns() {
    final left = <GalleryImageDTO>[];
    final right = <GalleryImageDTO>[];
    double leftHeight = 0;
    double rightHeight = 0;

    for (final item in _items) {
      final ratio = item.aspectRatioHeightOverWidth + 0.24;
      if (leftHeight <= rightHeight) {
        left.add(item);
        leftHeight += ratio;
      } else {
        right.add(item);
        rightHeight += ratio;
      }
    }
    return (left, right);
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    final (leftItems, rightItems) = _buildColumns();

    return LakeScaffold(
      appBar: AppBar(
        title: Text(_selectMode ? '已选 ${_selectedIds.length} 项' : '图库${_total > 0 ? ' ($_total)' : ''}'),
        actions: [
          if (_items.isNotEmpty)
            IconButton(
              tooltip: _selectMode ? '取消多选' : '批量管理',
              onPressed: _toggleSelectMode,
              icon: Icon(
                _selectMode
                    ? Icons.close_rounded
                    : Icons.checklist_rounded,
              ),
            ),
          Builder(
            builder: (ctx) => FilterDrawerButton(
              hasActiveFilters: _hasActiveFilters,
              onPressed: () => _openFilterDrawer(ctx),
            ),
          ),
        ],
      ),
      endDrawer: AppFilterDrawer(
        title: '图库筛选',
        onReset: _resetFilters,
        onApply: _applyFilters,
        children: [
          TextField(
            controller: _keywordCtrl,
            decoration: const InputDecoration(
              labelText: '关键字搜索',
              hintText: '文件名 / 备注 / OCR 文本',
              prefixIcon: Icon(Icons.search_rounded, size: 20),
            ),
          ),
          const SizedBox(height: 18),
          Text(
            '图片分类',
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: palette.textPrimary,
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              ChoiceChip(
                label: const Text('全部分类'),
                selected: _draftCategory.isEmpty,
                onSelected: (_) => setState(() => _draftCategory = ''),
              ),
              ..._categories.map(
                (cat) => ChoiceChip(
                  label: Text('${cat.name} (${cat.count})'),
                  selected: _draftCategory == cat.name,
                  onSelected: (_) => setState(() => _draftCategory = cat.name),
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          Text(
            '存储位置',
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: palette.textPrimary,
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              ChoiceChip(
                label: const Text('全部'),
                selected: _draftStorage == null,
                onSelected: (_) => setState(() => _draftStorage = null),
              ),
              ...GalleryStorageType.values.map(
                (st) => ChoiceChip(
                  label: Text(st.label),
                  selected: _draftStorage == st,
                  onSelected: (_) => setState(() => _draftStorage = st),
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          Text(
            'OCR 状态',
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: palette.textPrimary,
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              ChoiceChip(
                label: const Text('全部'),
                selected: _draftOcr == null,
                onSelected: (_) => setState(() => _draftOcr = null),
              ),
              ...GalleryOcrStatus.values.map(
                (status) => ChoiceChip(
                  label: Text(status.label),
                  selected: _draftOcr == status,
                  onSelected: (_) => setState(() => _draftOcr = status),
                ),
              ),
            ],
          ),
        ],
      ),
      floatingActionButton: _selectMode
          ? null
          : FloatingActionButton.extended(
              onPressed: _openUpload,
              icon: const Icon(Icons.add_photo_alternate_rounded),
              label: const Text('上传'),
            ),
      bottomNavigationBar: _selectMode
          ? SafeArea(
              child: Container(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
                decoration: BoxDecoration(
                  color: palette.isDay
                      ? Colors.white.withValues(alpha: 0.94)
                      : const Color(0xFF0F1D35).withValues(alpha: 0.94),
                  border: Border(top: BorderSide(color: palette.divider)),
                ),
                child: Row(
                  children: [
                    TextButton(
                      onPressed: () {
                        setState(() {
                          if (_selectedIds.length == _items.length) {
                            _selectedIds.clear();
                          } else {
                            _selectedIds
                              ..clear()
                              ..addAll(_items.map((e) => e.id));
                          }
                        });
                      },
                      child: Text(
                        _selectedIds.length == _items.length ? '取消全选' : '全选当前',
                      ),
                    ),
                    const Spacer(),
                    FilledButton.icon(
                      style: FilledButton.styleFrom(
                        backgroundColor: const Color(0xFFE11D48),
                      ),
                      onPressed: _selectedIds.isEmpty ? null : _batchDelete,
                      icon: const Icon(Icons.delete_outline_rounded, size: 18),
                      label: Text('删除 (${_selectedIds.length})'),
                    ),
                  ],
                ),
              ),
            )
          : null,
      body: RefreshIndicator(
        onRefresh: _refreshAll,
        child: _loading && _items.isEmpty
            ? const Center(child: CircularProgressIndicator())
            : _items.isEmpty
                ? ListView(
                    children: [
                      const SizedBox(height: 110),
                      EmptyStateView(
                        icon: Icons.photo_library_outlined,
                        message: _hasActiveFilters
                            ? '当前筛选条件下暂无图片'
                            : '图库还是空的，点击右下角上传第一张图片吧',
                        action: _hasActiveFilters
                            ? OutlinedButton(
                                onPressed: _resetFilters,
                                child: const Text('重置筛选'),
                              )
                            : FilledButton.icon(
                                onPressed: _openUpload,
                                icon: const Icon(Icons.add_photo_alternate_rounded, size: 18),
                                label: const Text('上传图片'),
                              ),
                      ),
                    ],
                  )
                : ListView(
                    controller: _scrollController,
                    padding: const EdgeInsets.fromLTRB(12, 8, 12, 92),
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: Column(
                              children: leftItems
                                  .map(
                                    (item) => Padding(
                                      padding: const EdgeInsets.only(bottom: 10),
                                      child: _GalleryCard(
                                        item: item,
                                        selectMode: _selectMode,
                                        selected: _selectedIds.contains(item.id),
                                        onTap: () {
                                          if (_selectMode) {
                                            _toggleSelect(item.id);
                                          } else {
                                            _openDetail(item);
                                          }
                                        },
                                        onLongPress: () {
                                          if (!_selectMode) {
                                            setState(() {
                                              _selectMode = true;
                                              _selectedIds.add(item.id);
                                            });
                                          } else {
                                            _openPreview(item);
                                          }
                                        },
                                        onPreviewTap: () => _openPreview(item),
                                      ),
                                    ),
                                  )
                                  .toList(),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              children: rightItems
                                  .map(
                                    (item) => Padding(
                                      padding: const EdgeInsets.only(bottom: 10),
                                      child: _GalleryCard(
                                        item: item,
                                        selectMode: _selectMode,
                                        selected: _selectedIds.contains(item.id),
                                        onTap: () {
                                          if (_selectMode) {
                                            _toggleSelect(item.id);
                                          } else {
                                            _openDetail(item);
                                          }
                                        },
                                        onLongPress: () {
                                          if (!_selectMode) {
                                            setState(() {
                                              _selectMode = true;
                                              _selectedIds.add(item.id);
                                            });
                                          } else {
                                            _openPreview(item);
                                          }
                                        },
                                        onPreviewTap: () => _openPreview(item),
                                      ),
                                    ),
                                  )
                                  .toList(),
                            ),
                          ),
                        ],
                      ),
                      if (_loadingMore)
                        const Padding(
                          padding: EdgeInsets.symmetric(vertical: 16),
                          child: Center(
                            child: SizedBox(
                              width: 24,
                              height: 24,
                              child: CircularProgressIndicator(strokeWidth: 2.2),
                            ),
                          ),
                        )
                      else if (!_hasMore && _items.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 14),
                          child: Center(
                            child: Text(
                              '已展示全部 $_total 张图片',
                              style: TextStyle(
                                fontSize: 12,
                                color: palette.textSecondary,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
      ),
    );
  }
}

/// 瀑布流单张图片卡片
class _GalleryCard extends StatelessWidget {
  final GalleryImageDTO item;
  final bool selectMode;
  final bool selected;
  final VoidCallback onTap;
  final VoidCallback onLongPress;
  final VoidCallback onPreviewTap;

  const _GalleryCard({
    required this.item,
    required this.selectMode,
    required this.selected,
    required this.onTap,
    required this.onLongPress,
    required this.onPreviewTap,
  });

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    final aspectRatio = 1.0 / item.aspectRatioHeightOverWidth;

    return GlassCard(
      borderRadius: 16,
      padding: EdgeInsets.zero,
      onTap: onTap,
      child: GestureDetector(
        onLongPress: onLongPress,
        child: Container(
          decoration: selected
              ? BoxDecoration(
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: palette.accent, width: 2),
                )
              : null,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // 缩略图区域
              Stack(
                children: [
                  ClipRRect(
                    borderRadius: const BorderRadius.vertical(
                      top: Radius.circular(15),
                    ),
                    child: AspectRatio(
                      aspectRatio: aspectRatio,
                      child: Container(
                        color: palette.isDay
                            ? const Color(0xFFE2E8F0)
                            : const Color(0xFF132440),
                        child: Image.network(
                          item.resolvedThumbUrl,
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) => const Center(
                            child: Icon(Icons.broken_image_outlined, size: 28),
                          ),
                        ),
                      ),
                    ),
                  ),

                  // 左上角存储位置角标
                  Positioned(
                    left: 6,
                    top: 6,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                      decoration: BoxDecoration(
                        color: Colors.black54,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Icon(
                        item.storageType == GalleryStorageType.qiniu
                            ? Icons.cloud_outlined
                            : Icons.dns_outlined,
                        size: 12,
                        color: Colors.white,
                      ),
                    ),
                  ),

                  // 右上角：多选复选框 或 快速全屏预览按钮
                  Positioned(
                    right: 6,
                    top: 6,
                    child: selectMode
                        ? Container(
                            width: 22,
                            height: 22,
                            decoration: BoxDecoration(
                              color: selected ? palette.accent : Colors.black45,
                              shape: BoxShape.circle,
                              border: Border.all(color: Colors.white, width: 1.5),
                            ),
                            child: selected
                                ? const Icon(Icons.check, size: 14, color: Colors.white)
                                : null,
                          )
                        : InkWell(
                            onTap: onPreviewTap,
                            borderRadius: BorderRadius.circular(999),
                            child: Container(
                              padding: const EdgeInsets.all(4),
                              decoration: const BoxDecoration(
                                color: Colors.black45,
                                shape: BoxShape.circle,
                              ),
                              child: const Icon(
                                Icons.open_in_full_rounded,
                                size: 12,
                                color: Colors.white,
                              ),
                            ),
                          ),
                  ),
                ],
              ),

              // 卡片底部标题、备注摘要与分类标签
              Padding(
                padding: const EdgeInsets.fromLTRB(9, 8, 9, 9),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.remark.trim().isNotEmpty
                          ? item.remark.trim()
                          : (item.originalName.isNotEmpty
                              ? item.originalName
                              : '未命名图片'),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w600,
                        color: palette.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 5),
                    Row(
                      children: [
                        Flexible(
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 6,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: palette.chipBg,
                              borderRadius: BorderRadius.circular(6),
                            ),
                            child: Text(
                              item.category,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 10.5,
                                color: palette.textSecondary,
                              ),
                            ),
                          ),
                        ),
                        const Spacer(),
                        if (item.ocrStatus == GalleryOcrStatus.completed)
                          Icon(
                            Icons.document_scanner_rounded,
                            size: 13,
                            color: palette.accent,
                          )
                        else if (item.ocrStatus == GalleryOcrStatus.processing)
                          const SizedBox(
                            width: 11,
                            height: 11,
                            child: CircularProgressIndicator(strokeWidth: 1.5),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
