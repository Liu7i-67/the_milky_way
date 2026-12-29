import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/filter_drawer.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/data_dict_models.dart';
import '../../services/data_dict_api.dart';
import '../../stores/auth_store.dart';
import 'data_dict_item_sheet.dart';

/// 通用数据字典管理主页面（多条件筛选、分页列表、启停切换、增删改）
class DataDictScreen extends StatefulWidget {
  const DataDictScreen({super.key});

  @override
  State<DataDictScreen> createState() => _DataDictScreenState();
}

class _DataDictScreenState extends State<DataDictScreen> {
  final _titleCtrl = TextEditingController();
  String _scope = 'all'; // 'all' | 'global' | 'family'
  String? _familyId;
  String? _categoryId;
  String _status = 'all'; // 'all' | 'enabled' | 'disabled'

  int _page = 1;
  static const int _pageSize = 20;
  int _total = 0;
  int _totalPages = 1;

  List<DataDictFamilyOption> _families = [];
  List<DataDictCategoryDTO> _categories = [];
  List<DataDictItemDTO> _items = [];
  bool _loading = false;

  @override
  void initState() {
    super.initState();
    _loadMetaAndItems();
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadMetaAndItems({int page = 1}) async {
    setState(() => _loading = true);
    try {
      final results = await Future.wait([
        DataDictApi.fetchFamilies().catchError((_) => <DataDictFamilyOption>[]),
        DataDictApi.fetchCategories(
          scope: _scope,
          familyId: _scope == 'global' ? null : _familyId,
        ).catchError((_) => <DataDictCategoryDTO>[]),
        DataDictApi.fetchItems(
          paginated: true,
          page: page,
          pageSize: _pageSize,
          scope: _scope,
          familyId: _scope == 'global' ? null : _familyId,
          categoryId: _categoryId,
          isEnabled: _status == 'enabled'
              ? true
              : _status == 'disabled'
                  ? false
                  : null,
          title: _titleCtrl.text,
        ),
      ]);
      final listRes = results[2] as DataDictItemListResponse;
      if (!mounted) return;
      setState(() {
        _families = results[0] as List<DataDictFamilyOption>;
        _categories = results[1] as List<DataDictCategoryDTO>;
        _items = listRes.items;
        _total = listRes.total;
        _page = listRes.page ?? page;
        _totalPages = (listRes.totalPages ?? 1).clamp(1, 99999);
      });
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _resetFilters() {
    _titleCtrl.clear();
    setState(() {
      _scope = 'all';
      _familyId = null;
      _categoryId = null;
      _status = 'all';
      _page = 1;
    });
    _loadMetaAndItems(page: 1);
  }

  Future<void> _toggleStatus(DataDictItemDTO item) async {
    try {
      await DataDictApi.updateStatus(item.id, !item.isEnabled);
      if (mounted) {
        showAppToast(context, item.isEnabled ? '已停用字典项' : '已启用字典项');
        await _loadMetaAndItems(page: _page);
      }
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    }
  }

  Future<void> _deleteItem(DataDictItemDTO item) async {
    final ok = await showConfirmDialog(
      context,
      title: '删除字典项',
      content: '确认删除「${item.categoryName} / ${item.title}」吗？若分类为空将自动回收。',
      confirmText: '删除',
      destructive: true,
    );
    if (!ok) return;
    try {
      await DataDictApi.deleteItem(item.id);
      if (mounted) {
        showAppToast(context, '字典项已删除');
        await _loadMetaAndItems(page: _page);
      }
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    }
  }

  bool get _hasActiveFilters =>
      _titleCtrl.text.trim().isNotEmpty ||
      _scope != 'all' ||
      _familyId != null ||
      _categoryId != null ||
      _status != 'all';

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthStore>();
    final palette = context.watch<ThemeStore>().palette;
    final canCreate = auth.hasPermission('data_dict', 'create');
    final canUpdate = auth.hasPermission('data_dict', 'update');
    final canDelete = auth.hasPermission('data_dict', 'delete');
    final canToggle = auth.hasPermission('data_dict', 'toggle_status');

    return LakeScaffold(
      appBar: AppBar(
        title: const Text('数据字典'),
        actions: [
          Builder(
            builder: (ctx) => FilterDrawerButton(
              hasActiveFilters: _hasActiveFilters,
              onPressed: () => Scaffold.of(ctx).openEndDrawer(),
            ),
          ),
          IconButton(
            tooltip: '刷新',
            onPressed: _loading ? null : () => _loadMetaAndItems(page: _page),
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      endDrawer: AppFilterDrawer(
        title: '字典筛选',
        onReset: _resetFilters,
        onApply: () => _loadMetaAndItems(page: 1),
        children: [
          TextField(
            controller: _titleCtrl,
            textInputAction: TextInputAction.search,
            decoration: const InputDecoration(
              labelText: '标题关键字',
              hintText: '搜索标题关键字...',
              prefixIcon: Icon(Icons.search_rounded, size: 20),
            ),
          ),
          const SizedBox(height: 14),
          DropdownButtonFormField<String>(
            initialValue: _scope,
            decoration: const InputDecoration(labelText: '作用域'),
            items: const [
              DropdownMenuItem(value: 'all', child: Text('全部')),
              DropdownMenuItem(value: 'global', child: Text('系统全局')),
              DropdownMenuItem(value: 'family', child: Text('家庭私有')),
            ],
            onChanged: (v) {
              setState(() {
                _scope = v ?? 'all';
                if (_scope == 'global') _familyId = null;
                _categoryId = null;
              });
            },
          ),
          if (_scope != 'global' && _families.isNotEmpty) ...[
            const SizedBox(height: 14),
            DropdownButtonFormField<String?>(
              initialValue: _families.any((f) => f.id == _familyId)
                  ? _familyId
                  : null,
              decoration: const InputDecoration(labelText: '所属家庭'),
              items: [
                const DropdownMenuItem<String?>(
                  value: null,
                  child: Text('全部家庭'),
                ),
                ..._families.map(
                  (f) => DropdownMenuItem<String?>(
                    value: f.id,
                    child: Text(f.isActive ? f.name : '${f.name}（已停用）'),
                  ),
                ),
              ],
              onChanged: (v) => setState(() => _familyId = v),
            ),
          ],
          const SizedBox(height: 14),
          DropdownButtonFormField<String>(
            initialValue: _status,
            decoration: const InputDecoration(labelText: '启用状态'),
            items: const [
              DropdownMenuItem(value: 'all', child: Text('全部')),
              DropdownMenuItem(value: 'enabled', child: Text('启用')),
              DropdownMenuItem(value: 'disabled', child: Text('停用')),
            ],
            onChanged: (v) => setState(() => _status = v ?? 'all'),
          ),
          const SizedBox(height: 14),
          DropdownButtonFormField<String?>(
            initialValue: _categories.any((c) => c.id == _categoryId)
                ? _categoryId
                : null,
            decoration: const InputDecoration(labelText: '分类筛选'),
            items: [
              const DropdownMenuItem<String?>(
                value: null,
                child: Text('全部分类'),
              ),
              ..._categories.map(
                (c) => DropdownMenuItem<String?>(
                  value: c.id,
                  child: Text('${c.name}（${c.itemCount}）'),
                ),
              ),
            ],
            onChanged: (v) => setState(() => _categoryId = v),
          ),
        ],
      ),
      floatingActionButton: canCreate
          ? FloatingActionButton.extended(
              onPressed: () async {
                final created = await showDataDictItemSheet(
                  context,
                  families: _families,
                  categories: _categories,
                );
                if (created) await _loadMetaAndItems(page: 1);
              },
              icon: const Icon(Icons.add_rounded),
              label: const Text('新增字典项'),
            )
          : null,
      body: Column(
        children: [
          // 列表
          Expanded(
            child: _loading && _items.isEmpty
                ? const Center(child: CircularProgressIndicator())
                : RefreshIndicator(
                    onRefresh: () => _loadMetaAndItems(page: _page),
                    child: _items.isEmpty
                        ? ListView(
                            children: const [
                              SizedBox(height: 80),
                              EmptyStateView(message: '暂无符合条件的数据字典项'),
                            ],
                          )
                        : ListView.builder(
                            padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                            itemCount: _items.length,
                            itemBuilder: (context, index) {
                              final item = _items[index];
                              return GlassCard(
                                margin: const EdgeInsets.only(bottom: 10),
                                padding: const EdgeInsets.all(14),
                                borderRadius: 18,
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        Expanded(
                                          child: Text(
                                            item.title,
                                            style: TextStyle(
                                              fontSize: 15,
                                              fontWeight: FontWeight.w700,
                                              color: palette.textPrimary,
                                            ),
                                          ),
                                        ),
                                        StatusBadge(
                                          label: item.scopeLabel,
                                          color: item.familyId != null
                                              ? palette.warning
                                              : palette.accent,
                                        ),
                                        const SizedBox(width: 6),
                                        StatusBadge(
                                          label: item.isEnabled ? '启用' : '停用',
                                          color: item.isEnabled
                                              ? palette.success
                                              : palette.danger,
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      '分类：${item.categoryName} · 排序：${item.sortOrder}',
                                      style: TextStyle(
                                        fontSize: 12,
                                        color: palette.textSecondary,
                                      ),
                                    ),
                                    if (item.value.isNotEmpty) ...[
                                      const SizedBox(height: 6),
                                      Container(
                                        width: double.infinity,
                                        padding: const EdgeInsets.all(8),
                                        decoration: BoxDecoration(
                                          color: palette.chipBg,
                                          borderRadius: BorderRadius.circular(10),
                                        ),
                                        child: Text(
                                          item.value,
                                          maxLines: 3,
                                          overflow: TextOverflow.ellipsis,
                                          style: TextStyle(
                                            fontSize: 12.5,
                                            color: palette.textPrimary,
                                          ),
                                        ),
                                      ),
                                    ],
                                    if (item.remark.isNotEmpty) ...[
                                      const SizedBox(height: 4),
                                      Text(
                                        '备注：${item.remark}',
                                        style: TextStyle(
                                          fontSize: 12,
                                          color: palette.textSecondary,
                                        ),
                                      ),
                                    ],
                                    const SizedBox(height: 6),
                                    Row(
                                      children: [
                                        Expanded(
                                          child: Text(
                                            '更新：${formatLocalDateTime(item.updatedAt)}',
                                            style: TextStyle(
                                              fontSize: 11,
                                              color: palette.textSecondary,
                                            ),
                                          ),
                                        ),
                                        if (canToggle)
                                          IconButton(
                                            tooltip:
                                                item.isEnabled ? '停用' : '启用',
                                            visualDensity: VisualDensity.compact,
                                            onPressed: () => _toggleStatus(item),
                                            icon: Icon(
                                              item.isEnabled
                                                  ? Icons.toggle_on_rounded
                                                  : Icons.toggle_off_outlined,
                                              size: 24,
                                              color: item.isEnabled
                                                  ? palette.success
                                                  : palette.textSecondary,
                                            ),
                                          ),
                                        if (canUpdate)
                                          IconButton(
                                            tooltip: '编辑',
                                            visualDensity: VisualDensity.compact,
                                            onPressed: () async {
                                              final updated =
                                                  await showDataDictItemSheet(
                                                context,
                                                editing: item,
                                                families: _families,
                                                categories: _categories,
                                              );
                                              if (updated) {
                                                await _loadMetaAndItems(
                                                  page: _page,
                                                );
                                              }
                                            },
                                            icon: Icon(
                                              Icons.edit_outlined,
                                              size: 19,
                                              color: palette.accent,
                                            ),
                                          ),
                                        if (canDelete)
                                          IconButton(
                                            tooltip: '删除',
                                            visualDensity: VisualDensity.compact,
                                            onPressed: () => _deleteItem(item),
                                            icon: Icon(
                                              Icons.delete_outline_rounded,
                                              size: 19,
                                              color: palette.danger,
                                            ),
                                          ),
                                      ],
                                    ),
                                  ],
                                ),
                              );
                            },
                          ),
                  ),
          ),

          // 底部简易分页栏
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  '共 $_total 条 · 第 $_page / $_totalPages 页',
                  style: TextStyle(fontSize: 12, color: palette.textSecondary),
                ),
                Row(
                  children: [
                    IconButton(
                      visualDensity: VisualDensity.compact,
                      onPressed: _page > 1 && !_loading
                          ? () => _loadMetaAndItems(page: _page - 1)
                          : null,
                      icon: const Icon(Icons.chevron_left_rounded),
                    ),
                    IconButton(
                      visualDensity: VisualDensity.compact,
                      onPressed: _page < _totalPages && !_loading
                          ? () => _loadMetaAndItems(page: _page + 1)
                          : null,
                      icon: const Icon(Icons.chevron_right_rounded),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
