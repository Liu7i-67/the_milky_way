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

/// 个人密码本页面（筛选条件统一收进 endDrawer）
class PasswordBookScreen extends StatefulWidget {
  const PasswordBookScreen({super.key});

  @override
  State<PasswordBookScreen> createState() => _PasswordBookScreenState();
}

class _PasswordBookScreenState extends State<PasswordBookScreen> {
  final _keywordDraftController = TextEditingController();

  List<PasswordBookEntryDTO> _items = const [];
  final Set<String> _revealedIds = <String>{};
  bool _loading = true;
  String _appliedKeyword = '';

  @override
  void initState() {
    super.initState();
    _loadList();
  }

  @override
  void dispose() {
    _keywordDraftController.dispose();
    super.dispose();
  }

  Future<void> _loadList() async {
    setState(() => _loading = true);
    try {
      final res = await PasswordBookApi.fetchList(keyword: _appliedKeyword);
      if (!mounted) return;
      setState(() => _items = res.items);
    } catch (e) {
      if (!mounted) return;
      showAppToast(context, formatApiErrorMessage(e), isError: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _copy(String label, String text) async {
    await Clipboard.setData(ClipboardData(text: text));
    if (!mounted) return;
    showAppToast(context, '已复制$label');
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
        onRefresh: _loadList,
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
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
                    itemCount: _items.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 12),
                    itemBuilder: (context, index) {
                      final entry = _items[index];
                      final isRevealed = _revealedIds.contains(entry.id);
                      return _PasswordBookCard(
                        entry: entry,
                        isRevealed: isRevealed,
                        palette: palette,
                        onCopyName: () => _copy('名称', entry.name),
                        onCopyAccount: () => _copy('账号', entry.account),
                        onCopyPassword: () => _copy('密码', entry.password),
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
