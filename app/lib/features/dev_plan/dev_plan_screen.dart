import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/filter_drawer.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/dev_plan_models.dart';
import '../../services/dev_plan_api.dart';
import 'dev_plan_detail_screen.dart';

/// 每页加载条数
const int _kPageSize = 20;

/// 开发计划列表页
/// - 状态切换（未完成 / 已完成 / 全部）直接放置在主界面顶部，不收入抽屉；默认展示未完成计划
/// - 关键字搜索统一收进 endDrawer
/// - 支持滚动到底部自动加载下一页、一键复制正文、快捷切换完成状态
/// - 详情与编辑交互参考日记模块（独立沉浸式详情/编辑页）
class DevPlanScreen extends StatefulWidget {
  const DevPlanScreen({super.key});

  @override
  State<DevPlanScreen> createState() => _DevPlanScreenState();
}

class _DevPlanScreenState extends State<DevPlanScreen> {
  final _keywordDraftController = TextEditingController();
  final _scrollController = ScrollController();

  DevPlanStatusFilter _statusFilter = DevPlanStatusFilter.pending;
  String _appliedKeyword = '';
  List<DevPlanEntryDTO> _items = const [];
  bool _loading = true;
  bool _loadingMore = false;
  int _page = 1;
  int _total = 0;
  int _totalPages = 0;
  final Set<String> _togglingIds = <String>{};

  @override
  void initState() {
    super.initState();
    _scrollController.addListener(_onScroll);
    _loadList(reset: true);
  }

  @override
  void dispose() {
    _scrollController.dispose();
    _keywordDraftController.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (!_scrollController.hasClients) return;
    final pos = _scrollController.position;
    if (pos.pixels >= pos.maxScrollExtent - 160 &&
        !_loading &&
        !_loadingMore &&
        _page < _totalPages) {
      _loadList(reset: false);
    }
  }

  Future<void> _loadList({bool reset = true}) async {
    if (reset) {
      setState(() => _loading = true);
    } else {
      setState(() => _loadingMore = true);
    }
    final targetPage = reset ? 1 : _page + 1;
    try {
      final res = await DevPlanApi.fetchList(
        status: _statusFilter,
        keyword: _appliedKeyword,
        page: targetPage,
        pageSize: _kPageSize,
      );
      if (!mounted) return;
      setState(() {
        _page = res.page;
        _total = res.total;
        _totalPages = res.totalPages;
        if (reset) {
          _items = res.items;
        } else {
          final seen = _items.map((e) => e.id).toSet();
          _items = [
            ..._items,
            ...res.items.where((e) => seen.add(e.id)),
          ];
        }
      });
    } catch (err) {
      if (!mounted) return;
      showAppToast(context, formatApiErrorMessage(err), isError: true);
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
          _loadingMore = false;
        });
      }
    }
  }

  void _onStatusChanged(DevPlanStatusFilter next) {
    if (_statusFilter == next) return;
    setState(() => _statusFilter = next);
    _loadList(reset: true);
  }

  Future<void> _copyContent(DevPlanEntryDTO entry) async {
    await Clipboard.setData(ClipboardData(text: entry.content));
    if (!mounted) return;
    showAppToast(context, '已复制开发计划内容');
  }

  Future<void> _toggleStatus(DevPlanEntryDTO entry) async {
    if (_togglingIds.contains(entry.id)) return;
    final nextCompleted = !entry.isCompleted;
    setState(() => _togglingIds.add(entry.id));
    try {
      final updated = await DevPlanApi.toggleStatus(entry.id, nextCompleted);
      if (!mounted) return;
      showAppToast(context, nextCompleted ? '已标记为完成' : '已移回未完成');
      setState(() {
        if (_statusFilter != DevPlanStatusFilter.all) {
          _items = _items.where((e) => e.id != entry.id).toList();
          if (_total > 0) _total -= 1;
        } else {
          _items = _items
              .map((e) => e.id == entry.id ? updated : e)
              .toList();
        }
      });
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) {
        setState(() => _togglingIds.remove(entry.id));
      }
    }
  }

  Future<void> _openDetail([DevPlanEntryDTO? entry]) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => DevPlanDetailScreen(
          initialEntry: entry,
          onSaved: (_) {
            if (mounted) {
              _loadList(reset: true);
            }
          },
          onDeleted: (deletedId) {
            if (mounted) {
              setState(() {
                _items = _items.where((e) => e.id != deletedId).toList();
                if (_total > 0) _total -= 1;
              });
            }
          },
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    final hasActiveFilter = _appliedKeyword.trim().isNotEmpty;

    return LakeScaffold(
      appBar: AppBar(
        title: Text('开发计划 ($_total)'),
        actions: [
          Builder(
            builder: (btnCtx) => FilterDrawerButton(
              hasActiveFilters: hasActiveFilter,
              onPressed: () {
                _keywordDraftController.text = _appliedKeyword;
                Scaffold.of(btnCtx).openEndDrawer();
              },
            ),
          ),
        ],
      ),
      endDrawer: AppFilterDrawer(
        title: '筛选开发计划',
        onReset: () {
          _keywordDraftController.clear();
          setState(() => _appliedKeyword = '');
          _loadList(reset: true);
        },
        onApply: () {
          setState(() => _appliedKeyword = _keywordDraftController.text.trim());
          _loadList(reset: true);
        },
        children: [
          Text(
            '关键字',
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: palette.textPrimary,
            ),
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _keywordDraftController,
            decoration: const InputDecoration(
              hintText: '搜索标题或计划内容...',
              prefixIcon: Icon(Icons.search_rounded, size: 18),
            ),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openDetail(),
        icon: const Icon(Icons.add_rounded),
        label: const Text('新增计划'),
      ),
      body: SafeArea(
        child: Column(
          children: [
            // 状态切换直接放置在主界面顶部（不收入抽屉）
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
              child: GlassCard(
                borderRadius: 16,
                padding: const EdgeInsets.all(4),
                child: Row(
                  children: DevPlanStatusFilter.values.map((filter) {
                    final selected = _statusFilter == filter;
                    return Expanded(
                      child: InkWell(
                        borderRadius: BorderRadius.circular(12),
                        onTap: () => _onStatusChanged(filter),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 180),
                          padding: const EdgeInsets.symmetric(vertical: 8),
                          decoration: BoxDecoration(
                            color: selected
                                ? palette.accent
                                : Colors.transparent,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          alignment: Alignment.center,
                          child: Text(
                            filter.label,
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                              color: selected
                                  ? Colors.white
                                  : palette.textSecondary,
                            ),
                          ),
                        ),
                      ),
                    );
                  }).toList(),
                ),
              ),
            ),

            // 计划列表区域
            Expanded(
              child: RefreshIndicator(
                onRefresh: () => _loadList(reset: true),
                child: _loading
                    ? const Center(child: CircularProgressIndicator())
                    : _items.isEmpty
                        ? ListView(
                            children: [
                              const SizedBox(height: 80),
                              EmptyStateView(
                                icon: Icons.fact_check_outlined,
                                message: _appliedKeyword.isNotEmpty
                                    ? '未找到包含「$_appliedKeyword」的开发计划'
                                    : _statusFilter ==
                                            DevPlanStatusFilter.pending
                                        ? '当前没有未完成的开发计划'
                                        : _statusFilter ==
                                                DevPlanStatusFilter.completed
                                            ? '暂无已完成的开发计划'
                                            : '还没有开发计划，点击右下角新增吧',
                              ),
                            ],
                          )
                        : ListView.builder(
                            controller: _scrollController,
                            padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
                            itemCount: _items.length + 1,
                            itemBuilder: (context, index) {
                              if (index == _items.length) {
                                return _buildFooter(palette);
                              }
                              final entry = _items[index];
                              return _DevPlanCard(
                                entry: entry,
                                toggling: _togglingIds.contains(entry.id),
                                palette: palette,
                                onTap: () => _openDetail(entry),
                                onToggleStatus: () => _toggleStatus(entry),
                                onCopy: () => _copyContent(entry),
                              );
                            },
                          ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildFooter(LakePalette palette) {
    if (_loadingMore) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 18),
        child: Center(
          child: SizedBox(
            width: 22,
            height: 22,
            child: CircularProgressIndicator(strokeWidth: 2.2),
          ),
        ),
      );
    }
    final hasMore = _page < _totalPages;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 16),
      child: Center(
        child: Text(
          hasMore ? '上拉加载更多' : '已加载全部 $_total 条计划',
          style: TextStyle(
            fontSize: 12,
            color: palette.textSecondary,
          ),
        ),
      ),
    );
  }
}

class _DevPlanCard extends StatelessWidget {
  final DevPlanEntryDTO entry;
  final bool toggling;
  final LakePalette palette;
  final VoidCallback onTap;
  final VoidCallback onToggleStatus;
  final VoidCallback onCopy;

  const _DevPlanCard({
    required this.entry,
    required this.toggling,
    required this.palette,
    required this.onTap,
    required this.onToggleStatus,
    required this.onCopy,
  });

  @override
  Widget build(BuildContext context) {
    final completedColor = const Color(0xFF10B981);
    final accent = entry.isCompleted ? completedColor : palette.accent;

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: GlassCard(
        borderRadius: 18,
        onTap: onTap,
        padding: const EdgeInsets.fromLTRB(12, 12, 12, 12),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // 左侧状态勾选按钮
            InkWell(
              borderRadius: BorderRadius.circular(999),
              onTap: toggling ? null : onToggleStatus,
              child: Padding(
                padding: const EdgeInsets.all(4),
                child: toggling
                    ? SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: accent,
                        ),
                      )
                    : Icon(
                        entry.isCompleted
                            ? Icons.check_circle_rounded
                            : Icons.radio_button_unchecked_rounded,
                        size: 22,
                        color: accent,
                      ),
              ),
            ),
            const SizedBox(width: 8),

            // 中间标题与内容
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          entry.title.isNotEmpty ? entry.title : '无标题计划',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: entry.title.isNotEmpty
                                ? FontWeight.w700
                                : FontWeight.w500,
                            decoration: entry.isCompleted
                                ? TextDecoration.lineThrough
                                : null,
                            color: entry.title.isNotEmpty
                                ? palette.textPrimary
                                : palette.textSecondary,
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      IconButton(
                        tooltip: '复制计划内容',
                        visualDensity: VisualDensity.compact,
                        constraints: const BoxConstraints(
                          minWidth: 32,
                          minHeight: 32,
                        ),
                        padding: EdgeInsets.zero,
                        onPressed: onCopy,
                        icon: Icon(
                          Icons.copy_rounded,
                          size: 18,
                          color: palette.accent,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    entry.content,
                    maxLines: 4,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 13.5,
                      height: 1.55,
                      color: entry.isCompleted
                          ? palette.textSecondary
                          : palette.textPrimary.withValues(alpha: 0.9),
                    ),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: accent.withValues(alpha: 0.14),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          entry.isCompleted ? '已完成' : '未完成',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: accent,
                          ),
                        ),
                      ),
                      const Spacer(),
                      Text(
                        formatLocalDateTime(entry.updatedAt),
                        style: TextStyle(
                          fontSize: 11,
                          color: palette.textSecondary,
                        ),
                      ),
                    ],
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
