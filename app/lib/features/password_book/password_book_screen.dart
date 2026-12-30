import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/filter_drawer.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/password_book_models.dart';
import '../../services/password_book_api.dart';
import 'password_book_sheet.dart';

/// 密码默认隐藏展示的省略号占位符
const String _kMaskedPassword = '••••••••';

/// 每页加载条数
const int _kPageSize = 20;

/// 格式化单条密码本完整内容，供一键复制使用
String _formatEntryForCopyAll(PasswordBookEntryDTO entry) {
  final lines = <String>[
    '名称：${entry.name}',
    '账号：${entry.account}',
    '密码：${entry.password}',
  ];
  if (entry.loginUrl.trim().isNotEmpty) {
    lines.add('登录地址：${entry.loginUrl.trim()}');
  }
  if (entry.remark.trim().isNotEmpty) {
    lines.add('备注：${entry.remark.trim()}');
  }
  return lines.join('\n');
}

/// 个人密码本页面（筛选条件统一收进 endDrawer，支持分页加载更多）
class PasswordBookScreen extends StatefulWidget {
  const PasswordBookScreen({super.key});

  @override
  State<PasswordBookScreen> createState() => _PasswordBookScreenState();
}

class _PasswordBookScreenState extends State<PasswordBookScreen> {
  final _keywordDraftController = TextEditingController();
  final _scrollController = ScrollController();

  List<PasswordBookEntryDTO> _items = const [];
  final Set<String> _revealedIds = <String>{};
  bool _loading = true;
  bool _loadingMore = false;
  int _page = 1;
  int _total = 0;
  int _totalPages = 0;
  String _appliedKeyword = '';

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
      final res = await PasswordBookApi.fetchList(
        keyword: _appliedKeyword,
        page: targetPage,
        pageSize: _kPageSize,
      );
      if (!mounted) return;
      setState(() {
        _page = res.page;
        _total = res.total;
        _totalPages = res.totalPages;
        _items = reset ? res.items : [..._items, ...res.items];
      });
    } catch (e) {
      if (!mounted) return;
      showAppToast(context, formatApiErrorMessage(e), isError: true);
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
          _loadingMore = false;
        });
      }
    }
  }

  Future<void> _copy(String entryId, String label, String text) async {
    await Clipboard.setData(ClipboardData(text: text));
    if (!mounted) return;
    showAppToast(context, '已复制$label');
    // 静默更新后端排序将其置顶，不立即触发列表刷新
    _promoteSilently(entryId);
  }

  Future<void> _promoteSilently(String entryId) async {
    try {
      await PasswordBookApi.promote(entryId);
    } catch (_) {
      // 排序更新失败不影响复制成功体验
    }
  }

  Future<void> _openCreateOrEdit([PasswordBookEntryDTO? entry]) async {
    final saved = await showPasswordBookSheet(context, editingEntry: entry);
    if (saved == true && mounted) {
      showAppToast(context, entry == null ? '已新增密码记录' : '密码记录已更新');
      await _loadList();
    }
  }

  Future<void> _confirmDelete(PasswordBookEntryDTO entry) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('确认删除'),
        content: Text('确定要删除「${entry.name}」这条密码记录吗？删除后无法恢复。'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('取消'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: context.read<ThemeStore>().palette.danger,
            ),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('确认删除'),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;

    try {
      await PasswordBookApi.delete(entry.id);
      if (!mounted) return;
      setState(() => _revealedIds.remove(entry.id));
      showAppToast(context, '已删除密码记录');
      await _loadList();
    } catch (e) {
      if (!mounted) return;
      showAppToast(context, formatApiErrorMessage(e), isError: true);
    }
  }

  void _toggleReveal(String id) {
    setState(() {
      if (_revealedIds.contains(id)) {
        _revealedIds.remove(id);
      } else {
        _revealedIds.add(id);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    final hasActiveFilter = _appliedKeyword.trim().isNotEmpty;

    return LakeScaffold(
      appBar: AppBar(
        title: const Text('密码本'),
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
          IconButton(
            tooltip: '新增密码',
            onPressed: () => _openCreateOrEdit(),
            icon: const Icon(Icons.add_rounded),
          ),
        ],
      ),
      endDrawer: AppFilterDrawer(
        title: '筛选密码本',
        onReset: () {
          _keywordDraftController.clear();
          setState(() => _appliedKeyword = '');
          _loadList();
        },
        onApply: () {
          setState(() => _appliedKeyword = _keywordDraftController.text.trim());
          _loadList();
        },
        children: [
          TextField(
            controller: _keywordDraftController,
            decoration: const InputDecoration(
              labelText: '关键字',
              hintText: '搜索名称、账号、登录地址或备注',
              prefixIcon: Icon(Icons.search_rounded),
            ),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () => _loadList(reset: true),
        child: _loading && _items.isEmpty
            ? const Center(child: CircularProgressIndicator())
            : _items.isEmpty
                ? ListView(
                    children: [
                      const SizedBox(height: 100),
                      EmptyStateView(
                        icon: Icons.password_rounded,
                        message: hasActiveFilter
                            ? '未找到匹配「$_appliedKeyword」的密码记录'
                            : '还没有保存任何密码，点击右上角「+」开始记录',
                      ),
                    ],
                  )
                : ListView.separated(
                    controller: _scrollController,
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
                    itemCount: _items.length + 1,
                    separatorBuilder: (_, _) => const SizedBox(height: 12),
                    itemBuilder: (context, index) {
                      if (index == _items.length) {
                        if (_loadingMore) {
                          return const Padding(
                            padding: EdgeInsets.symmetric(vertical: 12),
                            child: Center(
                              child: SizedBox(
                                width: 22,
                                height: 22,
                                child: CircularProgressIndicator(strokeWidth: 2.2),
                              ),
                            ),
                          );
                        }
                        return Padding(
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          child: Center(
                            child: Text(
                              _page < _totalPages
                                  ? '上拉加载更多（已显示 ${_items.length}/$_total）'
                                  : '已显示全部 $_total 条',
                              style: TextStyle(
                                fontSize: 12,
                                color: palette.textSecondary,
                              ),
                            ),
                          ),
                        );
                      }
                      final entry = _items[index];
                      final isRevealed = _revealedIds.contains(entry.id);
                      return _PasswordBookCard(
                        entry: entry,
                        isRevealed: isRevealed,
                        palette: palette,
                        onCopyName: () => _copy(entry.id, '名称', entry.name),
                        onCopyAccount: () => _copy(entry.id, '账号', entry.account),
                        onCopyPassword: () => _copy(entry.id, '密码', entry.password),
                        onCopyAll: () =>
                            _copy(entry.id, '全部内容', _formatEntryForCopyAll(entry)),
                        onToggleReveal: () => _toggleReveal(entry.id),
                        onEdit: () => _openCreateOrEdit(entry),
                        onDelete: () => _confirmDelete(entry),
                      );
                    },
                  ),
      ),
    );
  }
}

class _PasswordBookCard extends StatelessWidget {
  final PasswordBookEntryDTO entry;
  final bool isRevealed;
  final LakePalette palette;
  final VoidCallback onCopyName;
  final VoidCallback onCopyAccount;
  final VoidCallback onCopyPassword;
  final VoidCallback onCopyAll;
  final VoidCallback onToggleReveal;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  const _PasswordBookCard({
    required this.entry,
    required this.isRevealed,
    required this.palette,
    required this.onCopyName,
    required this.onCopyAccount,
    required this.onCopyPassword,
    required this.onCopyAll,
    required this.onToggleReveal,
    required this.onEdit,
    required this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      borderRadius: 20,
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // 顶部：名称 + 复制名称 + 编辑/删除
          Row(
            children: [
              Expanded(
                child: Row(
                  children: [
                    Flexible(
                      child: Text(
                        entry.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                          color: palette.textPrimary,
                        ),
                      ),
                    ),
                    IconButton(
                      tooltip: '复制名称',
                      visualDensity: VisualDensity.compact,
                      onPressed: onCopyName,
                      icon: const Icon(Icons.copy_rounded, size: 17),
                    ),
                  ],
                ),
              ),
              IconButton(
                tooltip: '编辑',
                visualDensity: VisualDensity.compact,
                onPressed: onEdit,
                icon: const Icon(Icons.edit_rounded, size: 18),
              ),
              IconButton(
                tooltip: '删除',
                visualDensity: VisualDensity.compact,
                onPressed: onDelete,
                icon: Icon(
                  Icons.delete_outline_rounded,
                  size: 19,
                  color: palette.danger,
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),

          // 账号行
          _FieldRow(
            label: '账号',
            value: entry.account,
            palette: palette,
            trailing: IconButton(
              tooltip: '复制账号',
              visualDensity: VisualDensity.compact,
              onPressed: onCopyAccount,
              icon: const Icon(Icons.copy_rounded, size: 17),
            ),
          ),
          const SizedBox(height: 8),

          // 密码行（默认展示为省略号，支持显隐与一键复制）
          _FieldRow(
            label: '密码',
            value: isRevealed ? entry.password : _kMaskedPassword,
            monospace: isRevealed,
            palette: palette,
            trailing: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                IconButton(
                  tooltip: isRevealed ? '隐藏密码' : '显示密码',
                  visualDensity: VisualDensity.compact,
                  onPressed: onToggleReveal,
                  icon: Icon(
                    isRevealed
                        ? Icons.visibility_off_rounded
                        : Icons.visibility_rounded,
                    size: 18,
                  ),
                ),
                IconButton(
                  tooltip: '复制密码',
                  visualDensity: VisualDensity.compact,
                  onPressed: onCopyPassword,
                  icon: const Icon(Icons.copy_rounded, size: 17),
                ),
              ],
            ),
          ),

          if (entry.loginUrl.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              '地址：${entry.loginUrl}',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 12.5, color: palette.textSecondary),
            ),
          ],
          if (entry.remark.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(
              '备注：${entry.remark}',
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 12.5, color: palette.textSecondary),
            ),
          ],
          const SizedBox(height: 8),
          Align(
            alignment: Alignment.centerRight,
            child: OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                visualDensity: VisualDensity.compact,
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              ),
              onPressed: onCopyAll,
              icon: const Icon(Icons.copy_all_rounded, size: 16),
              label: const Text('复制全部', style: TextStyle(fontSize: 12.5)),
            ),
          ),
        ],
      ),
    );
  }
}

class _FieldRow extends StatelessWidget {
  final String label;
  final String value;
  final bool monospace;
  final LakePalette palette;
  final Widget trailing;

  const _FieldRow({
    required this.label,
    required this.value,
    this.monospace = false,
    required this.palette,
    required this.trailing,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 6, 4, 6),
      decoration: BoxDecoration(
        color: palette.inputFill,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: palette.glassBorder),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: TextStyle(fontSize: 11, color: palette.textSecondary),
                ),
                const SizedBox(height: 2),
                Text(
                  value,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    fontFamily: monospace ? 'monospace' : null,
                    color: palette.textPrimary,
                  ),
                ),
              ],
            ),
          ),
          trailing,
        ],
      ),
    );
  }
}
